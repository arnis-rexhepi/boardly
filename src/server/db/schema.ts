import { type SQL, sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Fractional-index keys must sort byte by byte ("a0" < "a0V" < "a1").
 * The "C" collation makes Postgres compare them that way instead of using
 * language rules, so ORDER BY matches the order the keys were generated in.
 */
const orderKey = customType<{ data: string }>({
  dataType() {
    return 'text COLLATE "C"';
  },
});

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const roleEnum = pgEnum("workspace_role", ["admin", "member", "guest"]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "mention",
  "assigned",
  "due_soon",
]);

/** People who signed in through Clerk. The id is Clerk's user id. */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  ...timestamps,
});

/** How much a person's AI agents did in their latest minute of use. One row per person, so it never grows. */
export const agentUsage = pgTable("agent_usage", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  minute: timestamp("minute", { withTimezone: true }).notNull(),
  requests: integer("requests").notNull(),
  changes: integer("changes").notNull(),
});

/** A team. Maps one to one to a Clerk organization; the id is Clerk's org id. */
export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  ...timestamps,
});

/** Who belongs to which workspace, and with which role. Our source of truth for permissions. */
export const memberships = pgTable(
  "memberships",
  {
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull().default("member"),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index().on(t.userId)],
);

/**
 * Pending invites. Clerk sends the email and handles joining; we remember
 * which Boardly role the person should get once they join.
 */
export const invitations = pgTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: roleEnum("role").notNull(),
    invitedById: text("invited_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.workspaceId, t.email)],
);

export const boards = pgTable(
  "boards",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    background: text("background").notNull().default("slate"),
    templateKey: text("template_key"),
    /** Random token for the read-only public link. Null means sharing is off. */
    shareToken: text("share_token").unique(),
    /** Latest copy of the whiteboard notes, kept for backups and search. */
    whiteboardSnapshot: jsonb("whiteboard_snapshot"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
    search: tsvector("search").generatedAlwaysAs(
      (): SQL => sql`to_tsvector('simple', coalesce(${boards.title}, ''))`,
    ),
  },
  (t) => [index().on(t.workspaceId), index("boards_search_idx").using("gin", t.search)],
);

export const lists = pgTable(
  "lists",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    position: orderKey("position").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  // Unique so two lists can never end up with the same order key.
  (t) => [uniqueIndex().on(t.boardId, t.position)],
);

export const cards = pgTable(
  "cards",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    position: orderKey("position").notNull(),
    /** Plain-text copy of the collaborative description, used for search and emails. */
    descriptionText: text("description_text").notNull().default(""),
    /** Rich-text copy (Tiptap JSON) of the description, used for the public read-only view. */
    descriptionJson: jsonb("description_json"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    dueCompletedAt: timestamp("due_completed_at", { withTimezone: true }),
    /** When the "due soon" reminder went out, so it is only sent once per due date. */
    dueReminderSentAt: timestamp("due_reminder_sent_at", { withTimezone: true }),
    coverColor: text("cover_color"),
    coverAttachmentId: text("cover_attachment_id"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
    search: tsvector("search").generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('simple', coalesce(${cards.title}, '')), 'A') || setweight(to_tsvector('simple', coalesce(${cards.descriptionText}, '')), 'B')`,
    ),
  },
  (t) => [
    index().on(t.boardId),
    uniqueIndex().on(t.listId, t.position),
    index().on(t.dueAt),
    index("cards_search_idx").using("gin", t.search),
  ],
);

export const labels = pgTable(
  "labels",
  {
    id: text("id").primaryKey(),
    boardId: text("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    name: text("name").notNull().default(""),
    color: text("color").notNull(),
    ...timestamps,
  },
  (t) => [index().on(t.boardId)],
);

export const cardLabels = pgTable(
  "card_labels",
  {
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    labelId: text("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.cardId, t.labelId] })],
);

export const cardAssignees = pgTable(
  "card_assignees",
  {
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.cardId, t.userId] }), index().on(t.userId)],
);

export const checklists = pgTable(
  "checklists",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    position: orderKey("position").notNull(),
    ...timestamps,
  },
  (t) => [index().on(t.cardId)],
);

export const checklistItems = pgTable(
  "checklist_items",
  {
    id: text("id").primaryKey(),
    checklistId: text("checklist_id")
      .notNull()
      .references(() => checklists.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: boolean("done").notNull().default(false),
    position: orderKey("position").notNull(),
    ...timestamps,
  },
  (t) => [index().on(t.checklistId)],
);

export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    /** UploadThing file key, needed to delete the file from storage. */
    fileKey: text("file_key").notNull(),
    size: integer("size").notNull(),
    contentType: text("content_type").notNull(),
    uploadedById: text("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.cardId)],
);

export const comments = pgTable(
  "comments",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    /** Plain text. Mentions are stored inline as @[Name](userId). */
    body: text("body").notNull(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.cardId, t.createdAt)],
);

export const commentReactions = pgTable(
  "comment_reactions",
  {
    commentId: text("comment_id")
      .notNull()
      .references(() => comments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.userId, t.emoji] })],
);

export const notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    type: notificationTypeEnum("type").notNull(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    boardId: text("board_id").references(() => boards.id, { onDelete: "cascade" }),
    cardId: text("card_id").references(() => cards.id, { onDelete: "cascade" }),
    /** Small snapshot (card title, comment excerpt) so the inbox renders without extra joins. */
    data: jsonb("data").$type<NotificationData>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

/** Append-only log of what happened on a board, shown as activity history. */
export const activities = pgTable(
  "activities",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    boardId: text("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    cardId: text("card_id").references(() => cards.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.boardId, t.createdAt), index().on(t.cardId, t.createdAt)],
);

export type NotificationData = {
  cardTitle?: string;
  boardTitle?: string;
  excerpt?: string;
  dueAt?: string;
};

export type UserRow = typeof users.$inferSelect;
export type WorkspaceRow = typeof workspaces.$inferSelect;
export type BoardRow = typeof boards.$inferSelect;
export type ListRow = typeof lists.$inferSelect;
export type CardRow = typeof cards.$inferSelect;
export type LabelRow = typeof labels.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];

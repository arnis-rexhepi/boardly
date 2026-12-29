import type { Role } from "./permissions";

/** What every server action returns. Expected failures come back as data, not exceptions. */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: string };

export type Member = {
  id: string;
  name: string;
  email: string;
  imageUrl: string | null;
  role: Role;
};

export type BoardDto = {
  id: string;
  workspaceId: string;
  title: string;
  background: string;
  shareToken: string | null;
  createdById: string | null;
  updatedAt: string;
};

export type ListDto = {
  id: string;
  boardId: string;
  title: string;
  position: string;
  updatedAt: string;
};

export type LabelDto = {
  id: string;
  boardId: string;
  name: string;
  color: string;
};

/** Everything a card tile on the board needs. Details are loaded when the card opens. */
export type CardSummary = {
  id: string;
  boardId: string;
  listId: string;
  title: string;
  position: string;
  dueAt: string | null;
  dueCompleted: boolean;
  coverColor: string | null;
  coverImageUrl: string | null;
  labelIds: string[];
  assigneeIds: string[];
  checklistDone: number;
  checklistTotal: number;
  commentCount: number;
  attachmentCount: number;
  hasDescription: boolean;
  updatedAt: string;
};

export type WorkspaceDto = { id: string; slug: string; name: string; imageUrl: string | null };

/** The whole board as one payload: used on first load and to resync after being offline. */
export type BoardSnapshot = {
  board: BoardDto;
  workspace: WorkspaceDto;
  lists: ListDto[];
  cards: CardSummary[];
  labels: LabelDto[];
  members: Member[];
  me: { id: string; role: Role } | null;
};

export type ChecklistItemDto = { id: string; text: string; done: boolean; position: string };
export type ChecklistDto = { id: string; title: string; position: string; items: ChecklistItemDto[] };

export type AttachmentDto = {
  id: string;
  name: string;
  url: string;
  size: number;
  contentType: string;
  uploadedById: string | null;
  createdAt: string;
};

export type ReactionDto = { emoji: string; userIds: string[] };

export type CommentDto = {
  id: string;
  authorId: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  reactions: ReactionDto[];
};

export type ActivityDto = {
  id: string;
  type: string;
  actorId: string | null;
  cardId: string | null;
  data: Record<string, unknown>;
  createdAt: string;
};

export type CardDetails = {
  card: CardSummary & {
    descriptionText: string;
    descriptionJson: unknown;
    createdAt: string;
    createdById: string | null;
    archived: boolean;
  };
  checklists: ChecklistDto[];
  attachments: AttachmentDto[];
  comments: CommentDto[];
  activity: ActivityDto[];
};

export type NotificationDto = {
  id: string;
  type: "mention" | "assigned" | "due_soon";
  actor: { id: string; name: string; imageUrl: string | null } | null;
  boardId: string | null;
  cardId: string | null;
  data: { cardTitle?: string; boardTitle?: string; excerpt?: string; dueAt?: string };
  readAt: string | null;
  createdAt: string;
};

export type SearchResult =
  | { kind: "board"; id: string; title: string; workspaceName: string; background: string }
  | {
      kind: "card";
      id: string;
      boardId: string;
      title: string;
      boardTitle: string;
      listTitle: string;
      snippet: string | null;
    };

/**
 * Messages the server broadcasts to everyone looking at a board after a change
 * is saved. Each carries the full new state of what changed, so applying the
 * same message twice (or out of order, using updatedAt) is harmless.
 */
export type BoardEvent =
  | { type: "card.upserted"; card: CardSummary; actorId: string }
  | { type: "card.removed"; cardId: string; actorId: string }
  | { type: "list.upserted"; list: ListDto; actorId: string }
  | { type: "list.removed"; listId: string; actorId: string }
  | { type: "label.upserted"; label: LabelDto; actorId: string }
  | { type: "label.removed"; labelId: string; actorId: string }
  // The share link is left out: visitors get these events too, and may only know an old link.
  | { type: "board.updated"; board: Omit<BoardDto, "shareToken">; actorId: string }
  | { type: "card.details"; cardId: string; actorId: string }
  | { type: "board.resync"; actorId: string }
  // Someone's access changed. `userId` is null for visitors who came through a share link.
  | { type: "access.changed"; userId: string | null };

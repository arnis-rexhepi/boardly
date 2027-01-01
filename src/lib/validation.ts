import { z } from "zod";
import { BOARD_BACKGROUNDS, LABEL_COLORS, LIMITS, REACTION_EMOJIS } from "./constants";
import { ID_PATTERN } from "./ids";
import { ROLES } from "./permissions";
import { TEMPLATE_KEYS } from "./templates";

/**
 * Input schemas for every server action. The client uses the same schemas for
 * instant form feedback, but the server always parses again: never trust the client.
 */

/** An id made by createId. */
export const id = z.string().regex(ID_PATTERN, "Invalid id");
const title = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Can't be empty")
    .max(max, `Keep it under ${max} characters`);

export const createBoardInput = z.object({
  workspaceId: z.string().min(1),
  title: title(LIMITS.boardTitle),
  background: z.enum(BOARD_BACKGROUNDS),
  templateKey: z.enum(TEMPLATE_KEYS),
});

export const updateBoardInput = z.object({
  boardId: id,
  title: title(LIMITS.boardTitle).optional(),
  background: z.enum(BOARD_BACKGROUNDS).optional(),
});

export const boardIdInput = z.object({ boardId: id });

export const setSharingInput = z.object({ boardId: id, enabled: z.boolean() });

export const createListInput = z.object({
  boardId: id,
  id,
  title: title(LIMITS.listTitle),
});

export const renameListInput = z.object({ listId: id, title: title(LIMITS.listTitle) });

export const moveListInput = z.object({
  listId: id,
  /** The list that should end up directly before this one, or null for first. */
  afterListId: id.nullable(),
});

export const listIdInput = z.object({ listId: id });

export const createCardInput = z.object({
  id,
  listId: id,
  title: title(LIMITS.cardTitle),
  /** Put the new card after this card, or at the end of the list when omitted. */
  afterCardId: id.nullable().optional(),
});

export const updateCardInput = z.object({
  cardId: id,
  title: title(LIMITS.cardTitle).optional(),
  dueAt: z.iso.datetime({ offset: true }).nullable().optional(),
  dueCompleted: z.boolean().optional(),
  coverColor: z.enum(LABEL_COLORS).nullable().optional(),
  coverAttachmentId: id.nullable().optional(),
});

export const moveCardInput = z.object({
  cardId: id,
  toListId: id,
  /** The card that should end up directly above this one, or null for the top. */
  afterCardId: id.nullable(),
});

export const cardIdInput = z.object({ cardId: id });

export const createLabelInput = z.object({
  boardId: id,
  id,
  name: z.string().trim().max(LIMITS.labelName),
  color: z.enum(LABEL_COLORS),
});

export const updateLabelInput = z.object({
  labelId: id,
  name: z.string().trim().max(LIMITS.labelName).optional(),
  color: z.enum(LABEL_COLORS).optional(),
});

export const labelIdInput = z.object({ labelId: id });

export const toggleCardLabelInput = z.object({ cardId: id, labelId: id, on: z.boolean() });

export const toggleAssigneeInput = z.object({ cardId: id, userId: z.string().min(1), on: z.boolean() });

export const createChecklistInput = z.object({
  cardId: id,
  id,
  title: title(LIMITS.checklistTitle),
});

export const renameChecklistInput = z.object({ checklistId: id, title: title(LIMITS.checklistTitle) });

export const checklistIdInput = z.object({ checklistId: id });

export const createChecklistItemInput = z.object({
  checklistId: id,
  id,
  text: title(LIMITS.checklistItem),
});

export const updateChecklistItemInput = z.object({
  itemId: id,
  text: title(LIMITS.checklistItem).optional(),
  done: z.boolean().optional(),
});

export const checklistItemIdInput = z.object({ itemId: id });

export const attachmentIdInput = z.object({ attachmentId: id });

export const createCommentInput = z.object({
  cardId: id,
  id,
  body: title(LIMITS.comment),
});

export const editCommentInput = z.object({ commentId: id, body: title(LIMITS.comment) });

export const commentIdInput = z.object({ commentId: id });

export const toggleReactionInput = z.object({
  commentId: id,
  emoji: z.enum(REACTION_EMOJIS),
  on: z.boolean(),
});

const role = z.enum(ROLES);

export const inviteMembersInput = z.object({
  workspaceId: z.string().min(1),
  emails: z
    .array(z.email({ error: (issue) => `“${issue.input}” isn't a valid email address` }).trim().toLowerCase())
    .min(1, "Add at least one email")
    .max(20, "Invite at most 20 people at once"),
  role,
});

export const changeRoleInput = z.object({
  workspaceId: z.string().min(1),
  userId: z.string().min(1),
  role,
});

export const removeMemberInput = z.object({
  workspaceId: z.string().min(1),
  userId: z.string().min(1),
});

export const revokeInvitationInput = z.object({
  workspaceId: z.string().min(1),
  invitationId: z.string().min(1),
});

export const searchInput = z.object({
  q: z.string().trim().min(1).max(200),
});

export const notificationIdsInput = z.object({
  ids: z.array(id).max(200).optional(),
});

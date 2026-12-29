import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { LIMITS } from "@/lib/constants";
import { createId, ID_PATTERN } from "@/lib/ids";
import { addMentions } from "@/lib/mentions";
import { sortByPosition } from "@/lib/ordering";
import { TEMPLATE_KEYS, TEMPLATES } from "@/lib/templates";
import {
  createBoardInput,
  createCardInput,
  createChecklistInput,
  createChecklistItemInput,
  createListInput,
  updateCardInput,
  updateChecklistItemInput,
} from "@/lib/validation";
import { requireCard, requireList } from "../access";
import { createBoard } from "../actions/boards";
import { createCard, moveCard, toggleAssignee, toggleCardLabel, updateCard } from "../actions/cards";
import { createChecklist, createChecklistItem, updateChecklistItem } from "../actions/checklists";
import { createComment } from "../actions/comments";
import { createList } from "../actions/lists";
import { db } from "../db";
import { cards, labels, memberships, users, type BoardRow } from "../db/schema";
import { AppError } from "../errors";
import { boardId, boardUrl, cardId, cardUrl, workspaceId } from "./read-tools";
import { defineTool, unwrap } from "./tool";

const id = z.string().regex(ID_PATTERN, "Invalid id");
const listId = id.describe("A list's id, from get_board");
const labelIds = z.array(id).max(20).describe("Label ids, from get_board");
const userIds = z.array(z.string().min(1)).max(20).describe("People's ids, from get_board or list_members");
const dueAt = updateCardInput.shape.dueAt.describe(
  "Date and time with a time zone, such as 2030-01-31T17:00:00+01:00. Use the person's own time zone.",
);

/**
 * Checks labels and people before anything is saved, so a wrong id
 * can't leave a card that is only half set up.
 */
async function checkLabelsAndPeople(board: BoardRow, wanted: { labelIds?: string[]; assigneeIds?: string[] }) {
  const labelSet = new Set(wanted.labelIds);
  const peopleSet = new Set(wanted.assigneeIds);
  const [knownLabels, knownPeople] = await Promise.all([
    db
      .select({ id: labels.id })
      .from(labels)
      .where(and(eq(labels.boardId, board.id), inArray(labels.id, [...labelSet]))),
    db
      .select({ id: memberships.userId })
      .from(memberships)
      .where(
        and(
          eq(memberships.workspaceId, board.workspaceId),
          inArray(memberships.userId, [...peopleSet]),
          ne(memberships.role, "guest"),
        ),
      ),
  ]);
  if (knownLabels.length < labelSet.size) throw new AppError("INVALID", "One of those labels isn't on this board.");
  if (knownPeople.length < peopleSet.size) {
    throw new AppError("INVALID", "One of those people isn't in this workspace, or is a guest and can't be assigned.");
  }
}

/** Adds or removes labels and people, one after the other so history stays in order. */
async function setLabelsAndPeople(card: string, changes: { labelIds?: string[]; assigneeIds?: string[] }, on: boolean) {
  for (const labelId of changes.labelIds ?? []) unwrap(await toggleCardLabel({ cardId: card, labelId, on }));
  for (const userId of changes.assigneeIds ?? []) unwrap(await toggleAssignee({ cardId: card, userId, on }));
}

/**
 * Everything an agent can change. They all go through the app's own actions,
 * so the same checks, history, notifications and live updates apply. Archiving,
 * managing people and public links are left out on purpose: text on a card
 * could try to trick an agent into them.
 */
export const writeTools = [
  defineTool({
    name: "create_board",
    title: "Create a board",
    description: `Creates a board from a template. ${Object.values(TEMPLATES)
      .map((t) => `"${t.key}": ${t.description}`)
      .join(" ")} Templates other than blank come with sample cards.`,
    kind: "write",
    input: z.strictObject({
      workspaceId,
      title: createBoardInput.shape.title,
      template: z.enum(TEMPLATE_KEYS).default("blank"),
    }),
    run: async (input) => {
      const board = unwrap(
        await createBoard({
          workspaceId: input.workspaceId,
          title: input.title,
          templateKey: input.template,
          background: TEMPLATES[input.template].background,
        }),
      );
      return { id: board.id, url: boardUrl(board.id) };
    },
  }),
  defineTool({
    name: "create_list",
    title: "Add a list",
    description: "Adds a list at the end of a board.",
    kind: "write",
    input: z.strictObject({ boardId, title: createListInput.shape.title }),
    run: async (input) => {
      const list = unwrap(await createList({ ...input, id: createId() }));
      return { id: list.id, title: list.title };
    },
  }),
  defineTool({
    name: "create_card",
    title: "Add a card",
    description:
      "Adds a card at the end of a list, optionally with a due date, labels and people. Keep the title short; put details in a comment or checklist. People who are assigned get a notification.",
    kind: "write",
    input: z.strictObject({
      listId,
      title: createCardInput.shape.title,
      dueAt,
      labelIds: labelIds.optional(),
      assigneeIds: userIds.optional(),
    }),
    run: async (input) => {
      const { board } = await requireList(input.listId, "board:edit");
      await checkLabelsAndPeople(board, input);
      const card = unwrap(await createCard({ id: createId(), listId: input.listId, title: input.title }));
      if (input.dueAt) unwrap(await updateCard({ cardId: card.id, dueAt: input.dueAt }));
      await setLabelsAndPeople(card.id, input, true);
      return { id: card.id, title: card.title, url: cardUrl(board.id, card.id) };
    },
  }),
  defineTool({
    name: "update_card",
    title: "Change a card",
    description:
      "Changes a card's title, due date, labels or people. Only what you send changes. Use move_card to put it in another list.",
    kind: "write",
    input: z.strictObject({
      cardId,
      title: updateCardInput.shape.title,
      dueAt: dueAt.describe("A new due date with a time zone, or null to remove it"),
      dueCompleted: updateCardInput.shape.dueCompleted.describe("Marks the due date as done. Only for cards with a due date."),
      addLabelIds: labelIds.optional(),
      removeLabelIds: labelIds.optional(),
      addAssigneeIds: userIds.optional(),
      removeAssigneeIds: userIds.optional(),
    }),
    run: async (input) => {
      const { card, board } = await requireCard(input.cardId, "board:edit");
      const { title, dueCompleted } = input;
      const willHaveDueDate = input.dueAt === undefined ? card.dueAt !== null : input.dueAt !== null;
      if (dueCompleted && !willHaveDueDate) throw new AppError("INVALID", "This card has no due date to mark as done.");
      await checkLabelsAndPeople(board, {
        labelIds: [...(input.addLabelIds ?? []), ...(input.removeLabelIds ?? [])],
        assigneeIds: input.addAssigneeIds,
      });

      if (title !== undefined || input.dueAt !== undefined || dueCompleted !== undefined) {
        unwrap(await updateCard({ cardId: card.id, title, dueAt: input.dueAt, dueCompleted }));
      }
      await setLabelsAndPeople(card.id, { labelIds: input.removeLabelIds, assigneeIds: input.removeAssigneeIds }, false);
      await setLabelsAndPeople(card.id, { labelIds: input.addLabelIds, assigneeIds: input.addAssigneeIds }, true);
      return { id: card.id, title: title ?? card.title, url: cardUrl(board.id, card.id) };
    },
  }),
  defineTool({
    name: "move_card",
    title: "Move a card",
    description: "Moves a card to a list on the same board, or to the top or bottom of its own list.",
    kind: "write",
    input: z.strictObject({ cardId, toListId: listId, place: z.enum(["top", "bottom"]).default("bottom") }),
    run: async (input) => {
      const others = await db
        .select({ id: cards.id, position: cards.position })
        .from(cards)
        .where(and(eq(cards.listId, input.toListId), ne(cards.id, input.cardId)));
      const last = sortByPosition(others).at(-1);
      const card = unwrap(
        await moveCard({
          cardId: input.cardId,
          toListId: input.toListId,
          afterCardId: input.place === "bottom" ? (last?.id ?? null) : null,
        }),
      );
      return { id: card.id, title: card.title, listId: card.listId, url: cardUrl(card.boardId, card.id) };
    },
  }),
  defineTool({
    name: "create_checklist",
    title: "Add a checklist",
    description: "Adds a checklist with its items to a card.",
    kind: "write",
    input: z.strictObject({
      cardId,
      title: createChecklistInput.shape.title,
      items: z.array(createChecklistItemInput.shape.text).max(50).describe("The items, in order"),
    }),
    run: async (input) => {
      const checklist = unwrap(await createChecklist({ cardId: input.cardId, title: input.title, id: createId() }));
      const items = [];
      for (const text of input.items) {
        items.push({ ...unwrap(await createChecklistItem({ checklistId: checklist.id, id: createId(), text })), text });
      }
      return { id: checklist.id, items };
    },
  }),
  defineTool({
    name: "add_checklist_item",
    title: "Add a checklist item",
    description: "Adds one item at the end of a checklist that is already on a card.",
    kind: "write",
    input: z.strictObject({ checklistId: id.describe("A checklist's id, from get_card"), text: createChecklistItemInput.shape.text }),
    run: async (input) => unwrap(await createChecklistItem({ ...input, id: createId() })),
  }),
  defineTool({
    name: "update_checklist_item",
    title: "Change a checklist item",
    description: "Ticks or unticks a checklist item, or changes its text.",
    kind: "write",
    input: z.strictObject({
      itemId: id.describe("An item's id, from get_card"),
      done: updateChecklistItemInput.shape.done,
      text: updateChecklistItemInput.shape.text,
    }),
    run: async (input) => unwrap(await updateChecklistItem(input)),
  }),
  defineTool({
    name: "add_comment",
    title: "Comment on a card",
    description: `Posts a plain-text comment in the name of the person you are acting for, up to ${LIMITS.comment} characters. To mention people, put their ids in mentionUserIds; writing "@Name" in the text sets where the mention goes. They get a notification.`,
    kind: "write",
    input: z.strictObject({
      cardId,
      text: z.string().trim().min(1, "Can't be empty").max(LIMITS.comment),
      mentionUserIds: userIds.optional(),
    }),
    run: async (input) => {
      const { card, board } = await requireCard(input.cardId, "comment:create");
      const wanted = [...new Set(input.mentionUserIds)];
      const people = await db
        .select({ id: users.id, name: users.name })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(and(eq(memberships.workspaceId, board.workspaceId), inArray(memberships.userId, wanted)));
      if (people.length < wanted.length) throw new AppError("INVALID", "One of the people to mention isn't in this workspace.");
      const comment = unwrap(await createComment({ cardId: card.id, id: createId(), body: addMentions(input.text, people) }));
      return { id: comment.id, mentioned: people.map((p) => p.name), url: cardUrl(board.id, card.id) };
    },
  }),
];

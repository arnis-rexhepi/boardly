import { and, asc, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { boards, cards, lists, memberships } from "../db/schema";
import { deliverNotificationEmails } from "../email";
import { createNotifications } from "../notify";
import { loadAssignees } from "../queries";
import { inngest } from "./client";

const notificationEvent = z.object({ notificationIds: z.array(z.string()).max(500) });

/** Sends the emails for notifications created by an action (mentions, assignments). */
const sendNotificationEmails = inngest.createFunction(
  {
    id: "send-notification-emails",
    retries: 4,
    triggers: [{ event: "notifications/created" }],
  },
  async ({ event, step }) => {
    const { notificationIds } = notificationEvent.parse(event.data);
    await step.run("deliver", () => deliverNotificationEmails(notificationIds));
    return { sent: notificationIds.length };
  },
);

const REMIND_WITHIN_MS = 24 * 60 * 60 * 1000;

/**
 * Every 15 minutes, finds cards due in the next 24 hours that nobody has been
 * reminded about yet, and notifies their assignees (or the card's creator when
 * nobody is assigned). People who left the workspace aren't reminded.
 */
const dueDateReminders = inngest.createFunction(
  { id: "due-date-reminders", triggers: [{ cron: "*/15 * * * *" }] },
  async ({ step }) => {
    const ids = await step.run("create-reminders", async () => {
      const now = new Date();
      const due = await db
        .select({ card: cards, board: boards })
        .from(cards)
        .innerJoin(boards, eq(boards.id, cards.boardId))
        .innerJoin(lists, eq(lists.id, cards.listId))
        .where(
          and(
            gt(cards.dueAt, now),
            lte(cards.dueAt, new Date(now.getTime() + REMIND_WITHIN_MS)),
            isNull(cards.dueCompletedAt),
            isNull(cards.dueReminderSentAt),
            isNull(cards.archivedAt),
            isNull(lists.archivedAt),
            isNull(boards.archivedAt),
          ),
        )
        // If there are ever more than fit in one run, the most urgent go first.
        .orderBy(asc(cards.dueAt))
        .limit(500);
      if (due.length === 0) return [];

      const assignees = await loadAssignees(db, due.map((d) => d.card.id));
      const members = await db
        .select({ workspaceId: memberships.workspaceId, userId: memberships.userId })
        .from(memberships)
        .where(inArray(memberships.workspaceId, [...new Set(due.map((d) => d.board.workspaceId))]));
      const isMember = (workspaceId: string, userId: string) =>
        members.some((m) => m.workspaceId === workspaceId && m.userId === userId);

      return db.transaction(async (tx) => {
        const created = await createNotifications(
          tx,
          due.flatMap(({ card, board }) => {
            const people = assignees.filter((a) => a.cardId === card.id).map((a) => a.userId);
            const creator = card.createdById && isMember(board.workspaceId, card.createdById) ? [card.createdById] : [];
            const recipients = people.length > 0 ? people : creator;
            return recipients.map((userId) => ({
              userId,
              actorId: null,
              type: "due_soon" as const,
              workspaceId: board.workspaceId,
              boardId: board.id,
              cardId: card.id,
              data: { cardTitle: card.title, boardTitle: board.title, dueAt: card.dueAt?.toISOString() },
            }));
          }),
        );
        await tx
          .update(cards)
          .set({ dueReminderSentAt: now })
          .where(inArray(cards.id, due.map((d) => d.card.id)));
        return created;
      });
    });

    if (ids.length > 0) await step.run("send-emails", () => deliverNotificationEmails(ids));
    return { reminders: ids.length };
  },
);

/** Every background job, for the Inngest endpoint. */
export const functions = [sendNotificationEmails, dueDateReminders];

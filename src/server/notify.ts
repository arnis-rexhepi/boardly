import "server-only";
import { after } from "next/server";
import { services } from "@/env";
import { createId } from "@/lib/ids";
import type { Tx } from "./db";
import { notifications, type NotificationData } from "./db/schema";
import { deliverNotificationEmails } from "./email";
import { inngest } from "./inngest/client";

export type NewNotification = {
  userId: string;
  actorId: string | null;
  type: "mention" | "assigned" | "due_soon";
  workspaceId: string;
  boardId: string;
  cardId: string;
  data: NotificationData;
};

/**
 * Saves in-app notifications (inside the caller's transaction) and returns
 * their ids. Nobody is notified about their own actions.
 */
export async function createNotifications(tx: Tx, items: NewNotification[]): Promise<string[]> {
  const rows = items
    .filter((n) => n.userId !== n.actorId)
    .map((n) => ({ id: createId(), ...n }));
  if (rows.length === 0) return [];
  await tx.insert(notifications).values(rows);
  return rows.map((r) => r.id);
}

/**
 * Sends the matching emails in the background. With Inngest set up, the job
 * is queued there (retries, rate limits); otherwise it runs right after the response.
 */
export function queueNotificationEmails(notificationIds: string[]) {
  if (notificationIds.length === 0) return;
  after(async () => {
    if (services.jobs) {
      try {
        await inngest.send({ name: "notifications/created", data: { notificationIds } });
        return;
      } catch (error) {
        console.error("[notify] couldn't queue job, sending inline instead", error);
      }
    }
    // Without Inngest nothing tries again; the in-app notification is still there.
    await deliverNotificationEmails(notificationIds).catch((error) => console.error("[notify] emails not sent", error));
  });
}

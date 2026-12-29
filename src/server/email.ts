import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { render, toPlainText } from "react-email";
import { Resend } from "resend";
import { NotificationEmail } from "@/emails/notification-email";
import { env, services } from "@/env";
import { mentionsToPlainText } from "@/lib/mentions";
import { canRetryEmail, dueTimeForEmail, notificationHeading } from "@/lib/notification-text";
import { db } from "./db";
import { notifications, users } from "./db/schema";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

/**
 * Sends one email per notification that hasn't been emailed yet.
 * Safe to run twice: emailedAt is set right after sending, and already-sent ones are skipped.
 * Throws at the end if some could still go through later, so the background job tries those again.
 */
export async function deliverNotificationEmails(notificationIds: string[]) {
  if (notificationIds.length === 0) return;
  const actor = alias(users, "actor");
  const rows = await db
    .select({ notification: notifications, recipient: users, actorName: actor.name })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.userId))
    .leftJoin(actor, eq(actor.id, notifications.actorId))
    .where(and(inArray(notifications.id, notificationIds), isNull(notifications.emailedAt)));

  let retryLater = 0;
  for (const { notification, recipient, actorName } of rows) {
    const data = notification.data;
    const url = `${env.NEXT_PUBLIC_APP_URL}/b/${notification.boardId}?card=${notification.cardId}`;
    const heading = notificationHeading(notification.type, actorName, data.dueAt);
    const element = NotificationEmail({
      heading,
      body: data.excerpt
        ? mentionsToPlainText(data.excerpt)
        : notification.type === "due_soon" && data.dueAt
          ? `Due ${dueTimeForEmail(data.dueAt)}`
          : undefined,
      boardTitle: data.boardTitle ?? "Board",
      cardTitle: data.cardTitle ?? "Card",
      url,
      settingsUrl: `${env.NEXT_PUBLIC_APP_URL}/inbox`,
    });

    if (!services.email || !resend) {
      console.info(`[email] (not sent, RESEND_API_KEY missing) to ${recipient.email}: ${heading} → ${url}`);
    } else {
      const html = await render(element);
      const { error } = await resend.emails.send({
        from: env.EMAIL_FROM,
        to: recipient.email,
        subject: heading,
        html,
        text: toPlainText(html),
      });
      if (error) {
        console.error("[email] send failed", error);
        if (canRetryEmail(error.statusCode)) retryLater += 1;
        continue;
      }
    }
    await db.update(notifications).set({ emailedAt: new Date() }).where(eq(notifications.id, notification.id));
  }
  if (retryLater > 0) throw new Error(`${retryLater} notification emails could not be sent yet`);
}

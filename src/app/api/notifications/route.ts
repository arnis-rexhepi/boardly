import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { NotificationDto } from "@/lib/types";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { notifications, users } from "@/server/db/schema";
import { jsonRoute } from "@/server/http";

/** The signed-in user's latest notifications and how many are unread. */
export async function GET() {
  return jsonRoute(async (): Promise<{ items: NotificationDto[]; unread: number }> => {
    const user = await requireUser();
    const actor = alias(users, "actor");
    const [rows, [{ unread }]] = await Promise.all([
      db
        .select({ n: notifications, actorId: actor.id, actorName: actor.name, actorImage: actor.imageUrl })
        .from(notifications)
        .leftJoin(actor, eq(actor.id, notifications.actorId))
        .where(eq(notifications.userId, user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(50),
      db
        .select({ unread: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
    ]);

    return {
      unread,
      items: rows.map(({ n, actorId, actorName, actorImage }) => ({
        id: n.id,
        type: n.type,
        actor: actorId && actorName ? { id: actorId, name: actorName, imageUrl: actorImage } : null,
        boardId: n.boardId,
        cardId: n.cardId,
        data: n.data,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  });
}

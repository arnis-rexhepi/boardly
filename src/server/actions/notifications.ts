"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import type { ActionResult } from "@/lib/types";
import { notificationIdsInput } from "@/lib/validation";
import { requireUser } from "../auth";
import { db } from "../db";
import { notifications } from "../db/schema";
import { parse, runAction } from "../errors";

/** Marks some (or, without ids, all) of your notifications as read. */
export async function markNotificationsRead(input: unknown): Promise<ActionResult<{ count: number }>> {
  return runAction(async () => {
    const data = parse(notificationIdsInput, input ?? {});
    const user = await requireUser();
    const rows = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          // Scoped to the caller, so nobody can mark someone else's inbox.
          eq(notifications.userId, user.id),
          isNull(notifications.readAt),
          data.ids ? inArray(notifications.id, data.ids) : undefined,
        ),
      )
      .returning({ id: notifications.id });
    return { count: rows.length };
  });
}

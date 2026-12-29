"use server";

import { eq } from "drizzle-orm";
import { services } from "@/env";
import type { ActionResult } from "@/lib/types";
import { attachmentIdInput } from "@/lib/validation";
import { requireAttachment } from "../access";
import { logActivity } from "../activity";
import { db } from "../db";
import { attachments, cards } from "../db/schema";
import { parse, runAction } from "../errors";
import { broadcast } from "../liveblocks";
import { loadCardSummary } from "../queries";
import { getUtapi } from "../uploadthing";

/** Removes an attachment from the card and deletes the file from storage. */
export async function deleteAttachment(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(attachmentIdInput, input);
    const { user, attachment, card, board } = await requireAttachment(data.attachmentId, "board:edit");
    await db.transaction(async (tx) => {
      await tx.delete(attachments).where(eq(attachments.id, attachment.id));
      if (card.coverAttachmentId === attachment.id) {
        await tx.update(cards).set({ coverAttachmentId: null }).where(eq(cards.id, card.id));
      } else {
        await tx.update(cards).set({ updatedAt: new Date() }).where(eq(cards.id, card.id));
      }
      await logActivity(tx, {
        workspaceId: board.workspaceId,
        boardId: board.id,
        cardId: card.id,
        actorId: user.id,
        type: "attachment.removed",
        data: { name: attachment.name },
      });
    });
    if (services.uploads) {
      // The row is gone either way; a leftover file is harmless, so don't fail the request over it.
      await getUtapi().deleteFiles(attachment.fileKey).catch((error) => console.error("[uploads] delete failed", error));
    }
    const summary = await loadCardSummary(db, card.id);
    if (summary) broadcast(board.id, { type: "card.upserted", card: summary, actorId: user.id });
    broadcast(board.id, { type: "card.details", cardId: card.id, actorId: user.id });
    return { id: attachment.id };
  });
}

import "server-only";
import { eq } from "drizzle-orm";
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError, UTApi } from "uploadthing/server";
import { z } from "zod";
import { createId, ID_PATTERN } from "@/lib/ids";
import { requireCard } from "./access";
import { logActivity } from "./activity";
import { db } from "./db";
import { attachments, cards } from "./db/schema";
import { AppError } from "./errors";
import { broadcast } from "./liveblocks";
import { loadCardSummary } from "./queries";

const f = createUploadthing();

let utapiClient: UTApi | null = null;

/** UploadThing server client, used to delete files from storage. Created on first use. */
export function getUtapi(): UTApi {
  utapiClient ??= new UTApi();
  return utapiClient;
}

/** Upload routes. Permission is checked before the upload starts, never after. */
export const uploadRouter = {
  cardAttachment: f({
    image: { maxFileSize: "16MB", maxFileCount: 10 },
    pdf: { maxFileSize: "16MB", maxFileCount: 10 },
    text: { maxFileSize: "4MB", maxFileCount: 10 },
    blob: { maxFileSize: "16MB", maxFileCount: 10 },
  })
    .input(z.object({ cardId: z.string().regex(ID_PATTERN) }))
    .middleware(async ({ input }) => {
      try {
        const { user, card, board } = await requireCard(input.cardId, "board:edit");
        return { userId: user.id, cardId: card.id, boardId: board.id, workspaceId: board.workspaceId };
      } catch (error) {
        throw new UploadThingError(error instanceof AppError ? error.message : "You can't upload here.");
      }
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const id = createId();
      const isImage = file.type.startsWith("image/");
      await db.transaction(async (tx) => {
        await tx.insert(attachments).values({
          id,
          cardId: metadata.cardId,
          name: file.name,
          url: file.ufsUrl,
          fileKey: file.key,
          size: file.size,
          contentType: file.type || "application/octet-stream",
          uploadedById: metadata.userId,
        });
        // The first image becomes the cover, like most people expect.
        if (isImage) {
          const [card] = await tx.select().from(cards).where(eq(cards.id, metadata.cardId));
          if (card && !card.coverAttachmentId && !card.coverColor) {
            await tx.update(cards).set({ coverAttachmentId: id }).where(eq(cards.id, card.id));
          } else {
            await tx.update(cards).set({ updatedAt: new Date() }).where(eq(cards.id, metadata.cardId));
          }
        }
        await logActivity(tx, {
          workspaceId: metadata.workspaceId,
          boardId: metadata.boardId,
          cardId: metadata.cardId,
          actorId: metadata.userId,
          type: "attachment.added",
          data: { name: file.name },
        });
      });
      const summary = await loadCardSummary(db, metadata.cardId);
      if (summary) broadcast(metadata.boardId, { type: "card.upserted", card: summary, actorId: metadata.userId });
      broadcast(metadata.boardId, { type: "card.details", cardId: metadata.cardId, actorId: metadata.userId });
      return { attachmentId: id };
    }),
} satisfies FileRouter;

export type UploadRouter = typeof uploadRouter;

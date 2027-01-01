import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError, UTApi } from "uploadthing/server";
import type { UploadedFileData } from "uploadthing/types";
import { createId } from "@/lib/ids";
import { cardIdInput } from "@/lib/validation";
import { requireCard } from "./access";
import { logActivity, type Scope } from "./activity";
import { announceCard, touchCard } from "./card-changes";
import { db } from "./db";
import { attachments, cards } from "./db/schema";
import { AppError } from "./errors";
import { inRequestContext } from "./request-context";

const f = createUploadthing();

let utapiClient: UTApi | null = null;

/** UploadThing server client, used to delete files from storage. Created on first use. */
export function getUtapi(): UTApi {
  utapiClient ??= new UTApi();
  return utapiClient;
}

/** Records a finished upload on its card and tells everyone who has the board open. */
async function saveAttachment(scope: Required<Scope>, file: UploadedFileData) {
  const id = createId();
  await db.transaction(async (tx) => {
    await tx.insert(attachments).values({
      id,
      cardId: scope.card.id,
      name: file.name,
      url: file.ufsUrl,
      fileKey: file.key,
      size: file.size,
      contentType: file.type || "application/octet-stream",
      uploadedById: scope.user.id,
    });
    if (file.type.startsWith("image/")) {
      // The first image becomes the cover, like most people expect.
      await tx
        .update(cards)
        .set({ coverAttachmentId: id })
        .where(and(eq(cards.id, scope.card.id), isNull(cards.coverAttachmentId), isNull(cards.coverColor)));
    }
    await touchCard(tx, scope.card.id);
    await logActivity(tx, scope, { type: "attachment.added", data: { name: file.name } });
  });
  await announceCard(scope);
  return { attachmentId: id };
}

/**
 * Upload routes. Permission is checked before the upload starts, never after.
 * Every callback runs inside its own request (see request-context.ts), because
 * UploadThing can otherwise mix up people who upload at the same moment.
 */
export const uploadRouter = {
  cardAttachment: f({
    image: { maxFileSize: "16MB", maxFileCount: 10 },
    pdf: { maxFileSize: "16MB", maxFileCount: 10 },
    text: { maxFileSize: "4MB", maxFileCount: 10 },
    blob: { maxFileSize: "16MB", maxFileCount: 10 },
  })
    .input(cardIdInput)
    .middleware(async ({ req, input }) => {
      try {
        const { user, card, board } = await inRequestContext(req, () => requireCard(input.cardId, "board:edit"));
        // UploadThing keeps this with the upload and hands it back when the file has arrived.
        return { user: { id: user.id }, board: { id: board.id, workspaceId: board.workspaceId }, card: { id: card.id } };
      } catch (error) {
        throw new UploadThingError(error instanceof AppError ? error.message : "You can't upload here.");
      }
    })
    .onUploadComplete(({ req, metadata, file }) => inRequestContext(req, () => saveAttachment(metadata, file))),
} satisfies FileRouter;

export type UploadRouter = typeof uploadRouter;

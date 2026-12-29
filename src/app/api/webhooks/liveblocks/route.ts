import { WebhookHandler } from "@liveblocks/node";
import { eq } from "drizzle-orm";
import { env } from "@/env";
import { parseRoomId } from "@/lib/rooms";
import { db } from "@/server/db";
import { boards } from "@/server/db/schema";
import { syncDescriptions } from "@/server/description-sync";
import { broadcast, liveblocks } from "@/server/liveblocks";
import { loadCardSummaries } from "@/server/queries";

const handler = env.LIVEBLOCKS_WEBHOOK_SECRET ? new WebhookHandler(env.LIVEBLOCKS_WEBHOOK_SECRET) : null;

/**
 * Copies collaborative data from Liveblocks into Postgres after people edit it:
 * card descriptions (Yjs) for search, and whiteboard notes for backups.
 * Liveblocks batches these events, so this runs at most every few seconds per room.
 */
export async function POST(request: Request) {
  if (!handler || !liveblocks) return new Response("Webhooks are not configured", { status: 503 });

  let event;
  try {
    event = handler.verifyRequest({ headers: request.headers, rawBody: await request.text() });
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type === "ydocUpdated") {
    const room = parseRoomId(event.data.roomId);
    if (room?.kind === "board") {
      const changed = await syncDescriptions(room.boardId);
      // Card tiles show a "has description" icon, so tell viewers about the change.
      const summaries = await loadCardSummaries(db, { cardIds: changed });
      broadcast(room.boardId, ...summaries.map((card) => ({ type: "card.upserted" as const, card, actorId: "system" })));
    }
  }

  if (event.type === "storageUpdated") {
    const room = parseRoomId(event.data.roomId);
    if (room?.kind === "whiteboard") {
      const snapshot = await liveblocks.getStorageDocument(event.data.roomId, "json");
      await db.update(boards).set({ whiteboardSnapshot: snapshot }).where(eq(boards.id, room.boardId));
    }
  }

  return new Response("ok");
}

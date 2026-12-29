import "server-only";
import { Liveblocks, LiveblocksError } from "@liveblocks/node";
import { after } from "next/server";
import { env } from "@/env";
import { boardRoomId, whiteboardRoomId } from "@/lib/rooms";
import type { BoardEvent } from "@/lib/types";

/** Server-side Liveblocks client, or null when real-time isn't set up. */
export const liveblocks = env.LIVEBLOCKS_SECRET_KEY
  ? new Liveblocks({ secret: env.LIVEBLOCKS_SECRET_KEY })
  : null;

/**
 * Tells everyone viewing the board about a saved change.
 * Runs after the response is sent, so the person who made the change never
 * waits on it. If nobody is in the room yet, Liveblocks answers 404 and
 * there is simply no one to tell.
 */
export function broadcast(boardId: string, ...events: BoardEvent[]) {
  if (!liveblocks || events.length === 0) return;
  const client = liveblocks;
  after(async () => {
    for (const event of events) {
      try {
        await client.broadcastEvent(boardRoomId(boardId), event);
      } catch (error) {
        if (error instanceof LiveblocksError && error.status === 404) return;
        console.error("[liveblocks] broadcast failed", error);
      }
    }
  });
}

/**
 * Makes the open pages of one person (or of all share-link visitors, with null)
 * reload, so they ask for access again. Liveblocks can't take back access it
 * already gave; without this it would last until their token expires.
 */
export function announceAccessChange(boardIds: string[], userId: string | null) {
  if (!liveblocks || boardIds.length === 0) return;
  const client = liveblocks;
  const rooms = boardIds.flatMap((id) => [boardRoomId(id), whiteboardRoomId(id)]);
  after(async () => {
    const results = await Promise.allSettled(
      rooms.map((room) => client.broadcastEvent(room, { type: "access.changed", userId })),
    );
    for (const result of results) {
      // A 404 means nobody has ever opened that room.
      if (result.status === "rejected" && !(result.reason instanceof LiveblocksError && result.reason.status === 404)) {
        console.error("[liveblocks] access change not announced", result.reason);
      }
    }
  });
}

export { colorForUser } from "@/lib/colors";

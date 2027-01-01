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

/** Liveblocks answers 404 for a room nobody has ever opened, so there is no one to tell. */
const isUnopenedRoom = (error: unknown) => error instanceof LiveblocksError && error.status === 404;

/**
 * Tells everyone viewing the board about a saved change.
 * Runs after the response is sent, so the person who made the change never
 * waits on it.
 */
export function broadcast(boardId: string, ...events: BoardEvent[]) {
  if (!liveblocks || events.length === 0) return;
  const client = liveblocks;
  after(async () => {
    for (const event of events) {
      try {
        await client.broadcastEvent(boardRoomId(boardId), event);
      } catch (error) {
        if (isUnopenedRoom(error)) return;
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
      if (result.status === "rejected" && !isUnopenedRoom(result.reason)) {
        console.error("[liveblocks] access change not announced", result.reason);
      }
    }
  });
}

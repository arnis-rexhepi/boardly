import { eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/permissions";
import { parseRoomId } from "@/lib/rooms";
import { getCurrentUser, getRole } from "@/server/auth";
import { db } from "@/server/db";
import { boards } from "@/server/db/schema";
import { colorForUser, liveblocks } from "@/server/liveblocks";

const body = z.object({
  room: z.string().max(100),
  shareToken: z.string().max(64).optional(),
  visitorId: z.string().regex(/^[0-9A-Za-z]{16}$/).optional(),
});

// Read-only, but still allowed to show their cursor and that they're here.
const READ_WITH_PRESENCE = ["*:read", "room:presence:write"] as const;
const WRITE = ["*:write"] as const;

/**
 * Issues a Liveblocks access token for one room. This is the second permission
 * gate (after our server actions): guests and public viewers get a read-only
 * token, so Liveblocks itself rejects any edit they try to send.
 */
export async function POST(request: Request) {
  if (!liveblocks) return new Response("Real-time is not configured", { status: 503 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const room = parseRoomId(parsed.data.room);
  if (!room) return new Response("Unknown room", { status: 403 });

  const [board] = await db.select().from(boards).where(eq(boards.id, room.boardId));
  if (!board || board.archivedAt) return new Response("Forbidden", { status: 403 });

  const user = await getCurrentUser();
  const role = user ? await getRole(user.id, board.workspaceId) : null;

  if (user && role) {
    const session = liveblocks.prepareSession(user.id, {
      userInfo: { name: user.name, avatar: user.imageUrl ?? undefined, color: colorForUser(user.id) },
    });
    session.allow(parsed.data.room, can(role, "board:edit") ? WRITE : READ_WITH_PRESENCE);
    const { status, body: token } = await session.authorize();
    return new Response(token, { status });
  }

  // Not a member: only allowed in with the board's current public share token,
  // and only to the two rooms the share page shows.
  const { shareToken, visitorId } = parsed.data;
  const isSharedRoom = room.kind === "board" || room.kind === "whiteboard";
  if (isSharedRoom && board.shareToken && shareToken === board.shareToken && visitorId) {
    const session = liveblocks.prepareSession(`visitor:${visitorId}`, {
      userInfo: { name: "Visitor", color: colorForUser(visitorId) },
    });
    session.allow(parsed.data.room, READ_WITH_PRESENCE);
    const { status, body: token } = await session.authorize();
    return new Response(token, { status });
  }

  return new Response("Forbidden", { status: 403 });
}

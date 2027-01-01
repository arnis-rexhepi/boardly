import { eq } from "drizzle-orm";
import { z } from "zod";
import { colorForUser } from "@/lib/colors";
import { ID_PATTERN } from "@/lib/ids";
import { can } from "@/lib/permissions";
import { parseRoomId } from "@/lib/rooms";
import { getCurrentUser, getRole } from "@/server/auth";
import { db } from "@/server/db";
import { boards, type BoardRow } from "@/server/db/schema";
import { liveblocks } from "@/server/liveblocks";

const body = z.object({
  room: z.string().max(100),
  shareToken: z.string().max(64).optional(),
  visitorId: z.string().regex(ID_PATTERN).optional(),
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

  const visitor = await identify(board, parsed.data);
  if (!visitor) return new Response("Forbidden", { status: 403 });

  const session = liveblocks.prepareSession(visitor.id, {
    userInfo: { name: visitor.name, avatar: visitor.avatar, color: colorForUser(visitor.id) },
  });
  session.allow(parsed.data.room, visitor.canEdit ? WRITE : READ_WITH_PRESENCE);
  const { status, body: token } = await session.authorize();
  return new Response(token, { status });
}

/** Who is asking to join: a member, someone with the board's current public link, or nobody we can let in. */
async function identify(board: BoardRow, { shareToken, visitorId }: z.infer<typeof body>) {
  const user = await getCurrentUser();
  const role = user && (await getRole(user.id, board.workspaceId));
  if (user && role) {
    return { id: user.id, name: user.name, avatar: user.imageUrl ?? undefined, canEdit: can(role, "board:edit") };
  }
  if (visitorId && board.shareToken && shareToken === board.shareToken) {
    return { id: `visitor:${visitorId}`, name: "Visitor", canEdit: false };
  }
  return null;
}

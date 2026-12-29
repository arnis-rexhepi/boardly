import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireBoard } from "./auth";
import { db } from "./db";
import { boards } from "./db/schema";
import { AppError } from "./errors";
import { loadBoardSnapshot } from "./queries";

/** Turns "not found" and "no access" into the 404 page instead of an error screen. */
async function orNotFound<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof AppError) notFound();
    throw error;
  }
}

/** A board for a signed-in member, loaded once per request (shared by the page and its metadata). */
export const getMemberBoard = cache((boardId: string) =>
  orNotFound(async () => {
    const { user, board, role } = await requireBoard(boardId, "board:view");
    return loadBoardSnapshot(board, { id: user.id, role });
  }),
);

/** The board behind a public share link, or a 404 when the link is off or wrong. */
export const getSharedBoard = cache((token: string) =>
  orNotFound(async () => {
    const [board] = await db
      .select()
      .from(boards)
      .where(and(eq(boards.shareToken, token), isNull(boards.archivedAt)));
    if (!board) notFound();
    return loadBoardSnapshot(board, null);
  }),
);

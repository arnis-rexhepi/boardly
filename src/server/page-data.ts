import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireSharedBoard } from "./access";
import { requireBoard, requireWorkspaceBySlug } from "./auth";
import { AppError } from "./errors";
import { loadBoardSnapshot } from "./queries";

/*
 * What pages show. Each is loaded once per request, so a page, its layout and
 * its title can all ask for it.
 */

/** Turns "not found" and "no access" into the 404 page instead of an error screen. */
async function orNotFound<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof AppError) notFound();
    throw error;
  }
}

/** A workspace for one of its members, with their role in it. */
export const getMyWorkspace = cache((slug: string) => orNotFound(() => requireWorkspaceBySlug(slug, "board:view")));

/** A board for a signed-in member. */
export const getMemberBoard = cache((boardId: string) =>
  orNotFound(async () => {
    const { user, board, role } = await requireBoard(boardId, "board:view");
    return loadBoardSnapshot(board, { id: user.id, role });
  }),
);

/** The board behind a public share link. */
export const getSharedBoard = cache((token: string) =>
  orNotFound(async () => loadBoardSnapshot(await requireSharedBoard(token), null)),
);

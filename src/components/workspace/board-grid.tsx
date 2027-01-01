import Link from "next/link";
import { RelativeTime } from "@/components/shared/relative-time";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { BoardTile } from "@/server/queries";
import { BoardMiniature } from "./board-miniature";
import { CreateBoardDialog } from "./create-board-dialog";

/** Grid of board tiles, or an empty state that invites creating the first board. */
export function BoardGrid({ boards, canCreate, workspaceId }: { boards: BoardTile[]; canCreate: boolean; workspaceId: string }) {
  if (boards.length === 0) {
    return (
      <Empty className="rounded-3xl bg-secondary py-20">
        <EmptyHeader>
          <EmptyTitle className="text-3xl font-bold tracking-tight">Start your first board</EmptyTitle>
          <EmptyDescription className="text-base">
            {canCreate
              ? "Begin blank or from a template like Sprint, Content calendar or Hiring. Everyone in the workspace sees changes live."
              : "When someone creates a board, it shows up here."}
          </EmptyDescription>
        </EmptyHeader>
        {canCreate ? (
          <EmptyContent>
            <CreateBoardDialog workspaceId={workspaceId} />
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-x-5 gap-y-7">
      {boards.map((board) => (
        <li key={board.id}>
          <Link
            href={`/b/${board.id}`}
            className="group block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
          >
            <BoardMiniature
              background={board.background}
              cardsPerList={board.cardsPerList}
              className="h-36 transition-shadow group-hover:shadow-lift"
            />
            <p className="mt-3 truncate text-lg leading-tight font-bold">{board.title}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {board.cardCount} {board.cardCount === 1 ? "card" : "cards"}, <RelativeTime date={board.updatedAt} />
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

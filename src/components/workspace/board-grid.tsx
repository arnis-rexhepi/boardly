import { LayoutGridIcon } from "lucide-react";
import Link from "next/link";
import { RelativeTime } from "@/components/shared/relative-time";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import type { BoardTile } from "@/server/queries";
import { CreateBoardDialog } from "./create-board-dialog";

/** A small drawing of a board's columns, so tiles read as boards at a glance. */
function MiniColumns({ count }: { count: number }) {
  const heights = [62, 40, 78, 30, 52];
  return (
    <div className="flex h-full items-start gap-1.5 p-3">
      {heights.slice(0, Math.max(2, Math.min(count, 5))).map((h, i) => (
        <span key={i} className="w-6 rounded-[5px] bg-white/70 shadow-[0_1px_0_oklch(0_0_0/0.04)] dark:bg-white/10" style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

/** Grid of board tiles, or an empty state that invites creating the first board. */
export function BoardGrid({ boards, canCreate, workspaceId }: { boards: BoardTile[]; canCreate: boolean; workspaceId: string }) {
  if (boards.length === 0) {
    return (
      <Empty className="rounded-xl border border-dashed bg-card py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LayoutGridIcon />
          </EmptyMedia>
          <EmptyTitle>Start your first board</EmptyTitle>
          <EmptyDescription>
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
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {boards.map((board) => (
        <li key={board.id}>
          <Link
            href={`/b/${board.id}`}
            className="group block overflow-hidden rounded-xl border bg-card shadow-card outline-none transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div data-bg={board.background} className="board-bg h-24 border-b">
              <MiniColumns count={board.listCount} />
            </div>
            <div className="space-y-1 px-3.5 py-3">
              <p className="truncate text-sm font-semibold">{board.title}</p>
              <p className="text-xs text-muted-foreground">
                {board.cardCount} {board.cardCount === 1 ? "card" : "cards"} · <RelativeTime date={board.updatedAt} />
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

import Link from "next/link";
import { BoardView } from "@/components/board/board-view";
import type { BoardViewName } from "@/components/board/board-header";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { services } from "@/env";
import { getSharedBoard } from "@/server/board-pages";
import { SIGN_IN_URL, SIGN_UP_URL } from "@/lib/routes";

/** A public, read-only board. Anyone with the link can look; nobody can change anything. */
export async function ShareScreen({ token, view }: { token: string; view: BoardViewName }) {
  const snapshot = await getSharedBoard(token);
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-background px-3 sm:px-4">
        <Link href="/" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Boardly home">
          <Logo />
        </Link>
        <span className="hidden truncate text-sm text-muted-foreground sm:inline">
          Shared by {snapshot.workspace.name}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button asChild variant="ghost" size="sm">
            <Link href={SIGN_IN_URL}>Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href={SIGN_UP_URL}>Try Boardly free</Link>
          </Button>
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        <BoardView key={snapshot.board.id} snapshot={snapshot} realtime={services.realtime} uploads={false} shareToken={token} view={view} />
      </main>
    </div>
  );
}

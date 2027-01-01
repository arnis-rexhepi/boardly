import Link from "next/link";
import { BoardView } from "@/components/board/board-view";
import type { BoardViewName } from "@/components/board/board-header";
import { LogoLink } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { services } from "@/env";
import { getSharedBoard } from "@/server/page-data";
import { SIGN_IN_URL, SIGN_UP_URL } from "@/lib/routes";

/** A public, read-only board. Anyone with the link can look; nobody can change anything. */
export async function ShareScreen({ token, view }: { token: string; view: BoardViewName }) {
  const snapshot = await getSharedBoard(token);
  return (
    <BoardView
      key={snapshot.board.id}
      snapshot={snapshot}
      realtime={services.realtime}
      uploads={false}
      shareToken={token}
      view={view}
      bar={{
        start: (
          <>
            <LogoLink compact />
            <span className="truncate px-1 font-medium">{snapshot.workspace.name}</span>
          </>
        ),
        end: (
          <>
            <Button asChild variant="ghost">
              <Link href={SIGN_IN_URL}>Sign in</Link>
            </Button>
            <Button asChild>
              <Link href={SIGN_UP_URL}>Try Boardly free</Link>
            </Button>
          </>
        ),
      }}
    />
  );
}

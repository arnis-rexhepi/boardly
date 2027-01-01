"use client";

import { useState } from "react";
import type { TopBarSides } from "@/components/app/top-bar";
import type { BoardSnapshot } from "@/lib/types";
import { Whiteboard } from "@/components/whiteboard/whiteboard";
import { BoardCanvas } from "./board-canvas";
import { BoardHeader, type BoardViewName } from "./board-header";
import { BoardProvider, useBoard } from "./board-provider";
import { BoardUiProvider } from "./board-ui";
import { CardPanel } from "./card/card-panel";
import { ConnectionStatus } from "./connection-status";
import { BoardRealtime } from "./realtime";
import { BoardShortcuts } from "./shortcuts";

type BoardViewProps = {
  snapshot: BoardSnapshot;
  /** Whether Liveblocks is configured on the server. */
  realtime: boolean;
  /** Whether file uploads are configured on the server. */
  uploads: boolean;
  /** Set on the public read-only page. */
  shareToken?: string | null;
  view?: BoardViewName;
  /** What goes left and right of the board's own tools in the top bar. */
  bar: TopBarSides;
};

/** A whole board screen: data, live connection, top bar and either the lists or the whiteboard. */
export function BoardView({ snapshot, realtime, uploads, shareToken = null, view = "board", bar }: BoardViewProps) {
  return (
    <BoardProvider snapshot={snapshot} realtime={realtime} uploads={uploads} shareToken={shareToken}>
      <BoardUiProvider>
        <BoardRealtime room={view}>
          <BoardScreen view={view} bar={bar} />
        </BoardRealtime>
      </BoardUiProvider>
    </BoardProvider>
  );
}

function BoardScreen({ view, bar }: { view: BoardViewName; bar: TopBarSides }) {
  const background = useBoard((s) => s.board.background);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  return (
    // A fixed height lets the lists scroll inside the board instead of the whole page.
    <div className="flex h-dvh flex-col">
      <BoardHeader view={view} bar={bar} onShowShortcuts={() => setShortcutsOpen(true)} />
      <main data-bg={background} className="board-bg board-colors flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">{view === "board" ? <BoardCanvas /> : <Whiteboard />}</div>
        {view === "board" ? <CardPanel /> : null}
      </main>
      <ConnectionStatus />
      <BoardShortcuts open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  );
}

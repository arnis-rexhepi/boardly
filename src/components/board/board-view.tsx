"use client";

import { useState } from "react";
import type { BoardSnapshot } from "@/lib/types";
import { Whiteboard } from "@/components/whiteboard/whiteboard";
import { BoardCanvas } from "./board-canvas";
import { BoardHeader, type BoardViewName } from "./board-header";
import { BoardProvider, useBoard } from "./board-provider";
import { BoardUiProvider } from "./board-ui";
import { CardDialog } from "./card/card-dialog";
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
};

/** A whole board screen: data, live connection, header and either the lists or the whiteboard. */
export function BoardView({ snapshot, realtime, uploads, shareToken = null, view = "board" }: BoardViewProps) {
  return (
    <BoardProvider snapshot={snapshot} realtime={realtime} uploads={uploads} shareToken={shareToken}>
      <BoardUiProvider>
        <BoardRealtime room={view}>
          <BoardScreen view={view} />
        </BoardRealtime>
      </BoardUiProvider>
    </BoardProvider>
  );
}

function BoardScreen({ view }: { view: BoardViewName }) {
  const background = useBoard((s) => s.board.background);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  return (
    <div data-bg={background} className="board-bg flex min-h-0 flex-1 flex-col">
      <BoardHeader view={view} onShowShortcuts={() => setShortcutsOpen(true)} />
      {view === "board" ? (
        <>
          <BoardCanvas />
          <CardDialog />
        </>
      ) : (
        <Whiteboard />
      )}
      <ConnectionStatus />
      <BoardShortcuts open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  );
}

"use client";

import { LiveblocksProvider, RoomProvider, useEventListener, useOthers, useStatus, useUpdateMyPresence } from "@liveblocks/react";
import { LiveMap, type LiveObject } from "@liveblocks/client";
import { createContext, use, useEffect, useMemo, useRef } from "react";
import { createId } from "@/lib/ids";
import { boardRoomId, whiteboardRoomId } from "@/lib/rooms";
import type { Note } from "@/liveblocks.config";
import { useBoardContext } from "./board-provider";

export type PresentUser = { connectionId: number; id: string; name: string; avatar?: string; color: string };

type PresenceValue = {
  enabled: boolean;
  /** People who have each card open. */
  viewersByCard: Map<string, PresentUser[]>;
  /** People typing in each card right now. */
  editorsByCard: Map<string, PresentUser[]>;
  /** Everyone else on the board. */
  others: PresentUser[];
  setPresence: (patch: Partial<Liveblocks["Presence"]>) => void;
  connection: "connected" | "connecting" | "reconnecting" | "disconnected" | "initial";
};

const noop = () => undefined;
const PresenceContext = createContext<PresenceValue>({
  enabled: false,
  viewersByCard: new Map(),
  editorsByCard: new Map(),
  others: [],
  setPresence: noop,
  connection: "disconnected",
});

/** Who else is here and what they're doing. Empty when real-time isn't set up. */
export function usePresence() {
  return use(PresenceContext);
}

export const INITIAL_PRESENCE: Liveblocks["Presence"] = {
  cursor: null,
  openCardId: null,
  editingCardId: null,
  selectedNoteId: null,
};

type OtherEntry = {
  connectionId: number;
  id: string;
  name: string;
  avatar?: string;
  color: string;
  openCardId: string | null;
  editingCardId: string | null;
};

/** Compares two lists of people field by field, so cursor-only changes don't re-render the board. */
function sameEntries(a: OtherEntry[], b: OtherEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every((x, i) => {
      const y = b[i];
      return (
        x.connectionId === y.connectionId &&
        x.name === y.name &&
        x.avatar === y.avatar &&
        x.openCardId === y.openCardId &&
        x.editingCardId === y.editingCardId
      );
    })
  );
}

export const emptyStorage = () => ({ notes: new LiveMap<string, LiveObject<Note>>() });

/** A random id per browser for anonymous viewers of public boards (so Liveblocks can tell them apart). */
export function visitorId(): string {
  const key = "boardly:visitor";
  let id = localStorage.getItem(key);
  if (!id || !/^[0-9A-Za-z]{16}$/.test(id)) {
    id = createId();
    localStorage.setItem(key, id);
  }
  return id;
}

/** Connects to Liveblocks with our own auth endpoint, which decides read or write access. */
export function RealtimeClient({ shareToken, children }: { shareToken: string | null; children: React.ReactNode }) {
  return (
    <LiveblocksProvider
      throttle={40}
      lostConnectionTimeout={4000}
      authEndpoint={async (room) => {
        const response = await fetch("/api/liveblocks-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room, ...(shareToken && { shareToken, visitorId: visitorId() }) }),
        });
        if (!response.ok) throw new Error(`Real-time access denied (${response.status})`);
        return response.json();
      }}
    >
      {children}
    </LiveblocksProvider>
  );
}

/**
 * Joins the board's room (or its whiteboard's room) and wires live events and
 * presence into the board. Board data changes arrive as events in the board room;
 * the whiteboard room also holds the shared sticky notes.
 */
export function BoardRealtime({ room = "board", children }: { room?: "board" | "whiteboard"; children: React.ReactNode }) {
  const { store, realtime, shareToken } = useBoardContext();
  const boardId = store.getState().board.id;

  if (!realtime) return children;
  return (
    <RealtimeClient shareToken={shareToken}>
      {/* The board room never uses storage (board data lives in Postgres); the whiteboard room starts empty. */}
      <RoomProvider
        id={room === "board" ? boardRoomId(boardId) : whiteboardRoomId(boardId)}
        initialPresence={INITIAL_PRESENCE}
        initialStorage={emptyStorage}
      >
        <PresenceBridge>{children}</PresenceBridge>
      </RoomProvider>
    </RealtimeClient>
  );
}

function PresenceBridge({ children }: { children: React.ReactNode }) {
  const { store, resync, queue } = useBoardContext();
  const status = useStatus();
  const updateMyPresence = useUpdateMyPresence();
  const lastStatus = useRef(status);

  // Every change saved by anyone arrives here as a small event.
  useEventListener(({ event }) => {
    if (event.type === "access.changed") {
      // Our role changed or we were removed: reload to get the access we have now.
      if (event.userId === (store.getState().me?.id ?? null)) window.location.reload();
      // Someone else's did: the member list and who is assigned may be different now.
      else void resync();
    } else if (event.type === "board.resync") void resync();
    else store.receive(event);
  });

  // Events are only heard while connected. Changes saved before that (between loading the page
  // and connecting, or during a dropped connection) were missed, so fetch the board again.
  useEffect(() => {
    const previous = lastStatus.current;
    lastStatus.current = status;
    if (status === "reconnecting" || status === "disconnected") queue.setOnline(navigator.onLine);
    if (status === "connected" && previous !== "connected") {
      if (previous === "reconnecting" || previous === "disconnected") queue.setOnline(true);
      void resync();
    }
  }, [status, resync, queue]);

  // Only re-render when what people look at changes, not on every cursor move.
  const others = useOthers(
    (list) =>
      list.map((o): OtherEntry => ({
        connectionId: o.connectionId,
        id: o.id,
        name: o.info.name,
        avatar: o.info.avatar,
        color: o.info.color,
        openCardId: o.presence.openCardId,
        editingCardId: o.presence.editingCardId,
      })),
    sameEntries,
  );

  const value = useMemo<PresenceValue>(() => {
    const viewersByCard = new Map<string, PresentUser[]>();
    const editorsByCard = new Map<string, PresentUser[]>();
    const unique = new Map<string, PresentUser>();
    for (const o of others) {
      const user = { connectionId: o.connectionId, id: o.id, name: o.name, avatar: o.avatar, color: o.color };
      // The same person in two tabs shows up once.
      if (!unique.has(o.id)) unique.set(o.id, user);
      if (o.openCardId) viewersByCard.set(o.openCardId, [...(viewersByCard.get(o.openCardId) ?? []), user]);
      if (o.editingCardId) editorsByCard.set(o.editingCardId, [...(editorsByCard.get(o.editingCardId) ?? []), user]);
    }
    return {
      enabled: true,
      viewersByCard,
      editorsByCard,
      others: [...unique.values()],
      setPresence: updateMyPresence,
      connection: status,
    };
  }, [others, updateMyPresence, status]);

  return <PresenceContext value={value}>{children}</PresenceContext>;
}

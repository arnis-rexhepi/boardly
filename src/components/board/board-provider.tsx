"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { fetchJson } from "@/lib/fetch-json";
import { can, type Action } from "@/lib/permissions";
import type { BoardSnapshot, CardSummary, Member } from "@/lib/types";
import { applyOptimistic, historyEntryFor, settleCommand, type BoardState, type Command } from "./board-state";
import { BoardStore, History } from "./board-store";
import { MutationQueue, type QueueStatus } from "./mutation-queue";
import { sendCommand } from "./run-command";

type BoardContextValue = {
  store: BoardStore;
  history: History;
  queue: MutationQueue;
  /** Applies a change instantly and sends it to the server in the background. */
  dispatch: (command: Command, options?: { record?: boolean }) => void;
  undo: () => void;
  redo: () => void;
  /** Reloads the whole board from the server. */
  resync: () => Promise<void>;
  /** Public read-only view (no account). */
  isPublic: boolean;
  shareToken: string | null;
  realtime: boolean;
  uploads: boolean;
};

const BoardContext = createContext<BoardContextValue | null>(null);

export function useBoardContext() {
  const value = use(BoardContext);
  if (!value) throw new Error("useBoardContext must be used inside <BoardProvider>");
  return value;
}

/** Shallow comparison for arrays and plain objects returned by selectors. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) return false;
  return keysA.every((key) => Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

/**
 * Reads part of the board state and re-renders only when that part changes.
 * Derived values (like a sorted array) are compared with `isEqual`, so a new
 * array with the same items doesn't cause a re-render.
 */
export function useBoard<T>(selector: (state: BoardState) => T, isEqual: (a: T, b: T) => boolean = Object.is): T {
  const { store } = useBoardContext();
  const cache = useRef<{ state: BoardState; selector: (state: BoardState) => T; value: T } | null>(null);
  const getSnapshot = () => {
    const state = store.getState();
    const cached = cache.current;
    if (cached && cached.state === state && cached.selector === selector) return cached.value;
    const value = selector(state);
    const stable = cached && isEqual(cached.value, value) ? cached.value : value;
    cache.current = { state, selector, value: stable };
    return stable;
  };
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

/** True when the current viewer may perform `action` on this board. */
export function useCan(action: Action): boolean {
  return useBoard((s) => can(s.me?.role, action));
}

/** Looks people up by id. Work of someone who left the workspace stays, so they get a stand-in name. */
export function useFindPerson() {
  const members = useBoard((s) => s.members);
  return (id: string | null | undefined): Pick<Member, "id" | "name"> & Partial<Member> =>
    members.find((m) => m.id === id) ?? { id: id ?? "gone", name: "Former member" };
}

/** The labels on a card, in the order they were added. */
export function useCardLabels(card: CardSummary) {
  return useBoard((s) => card.labelIds.flatMap((id) => s.labels[id] ?? []), shallowEqual);
}

/** The people a card is assigned to. */
export function useAssignees(card: CardSummary) {
  return useBoard((s) => s.members.filter((m) => card.assigneeIds.includes(m.id)), shallowEqual);
}

export function useHistoryStatus() {
  const { history } = useBoardContext();
  return useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot);
}

export function useQueueStatus(): QueueStatus {
  const { queue } = useBoardContext();
  return useSyncExternalStore(queue.subscribe, queue.getStatus, queue.getStatus);
}

/** Reloads the whole board from the server. Bursts of calls share one request. */
function createResync(url: string, store: BoardStore): () => Promise<void> {
  let inFlight: Promise<void> | null = null;
  let again = false;
  const load = async () => {
    do {
      again = false;
      await fetchJson<BoardSnapshot>(url, { cache: "no-store" })
        .then((fresh) => store.replace(fresh))
        .catch(() => undefined);
    } while (again);
    inFlight = null;
  };
  return () => {
    // A running fetch may have read the board before the latest change, so follow it with one more.
    if (inFlight) again = true;
    return (inFlight ??= load());
  };
}

/** Sets up the board's store, mutation queue and undo history for everything below it. */
export function BoardProvider({
  snapshot,
  realtime,
  uploads,
  shareToken = null,
  children,
}: {
  snapshot: BoardSnapshot;
  realtime: boolean;
  uploads: boolean;
  shareToken?: string | null;
  children: React.ReactNode;
}) {
  const boardId = snapshot.board.id;
  const isPublic = snapshot.me === null;

  // These live as long as the board is open. The page remounts this provider when the board changes.
  const [store] = useState(() => new BoardStore(snapshot));
  const [history] = useState(() => new History());
  const [resync] = useState(() =>
    createResync(shareToken ? `/api/share/${shareToken}` : `/api/boards/${boardId}`, store),
  );

  const [queue] = useState(
    () =>
      new MutationQueue({
        storageKey: `boardly:outbox:${boardId}:${snapshot.me?.id ?? "public"}`,
        store,
        send: sendCommand,
        settle: settleCommand,
        onRejected: (_command, error) => {
          toast.error(error);
          void resync();
        },
        onSignedOut: () => {
          toast.error("You're signed out. Your latest changes will be saved when you sign in again.", {
            duration: 10_000,
            // Reloading leads to the sign-in page, and back here afterwards.
            action: { label: "Sign in", onClick: () => window.location.reload() },
          });
        },
        onBackOnline: () => {
          toast.success("Back online. Your changes are saved.");
          void resync();
        },
      }),
  );

  useEffect(() => {
    if (!isPublic) queue.restoreSaved((command) => store.update((s) => applyOptimistic(s, command)));
    const online = () => queue.setOnline(true);
    const offline = () => queue.setOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      queue.dispose();
    };
  }, [isPublic, queue, store]);

  const dispatch = useCallback(
    (command: Command, { record = true }: { record?: boolean } = {}) => {
      if (isPublic) return;
      const before = store.getState();
      const entry = record ? historyEntryFor(before, command) : null;
      queue.enqueue(command, before);
      store.update((s) => applyOptimistic(s, command));
      if (entry) history.push(entry);
    },
    [history, isPublic, queue, store],
  );

  const undo = useCallback(() => {
    const entry = history.popUndo();
    if (!entry) return;
    dispatch(entry.undo, { record: false });
    toast(`Undid “${entry.label}”`, { duration: 2000 });
  }, [dispatch, history]);

  const redo = useCallback(() => {
    const entry = history.popRedo();
    if (!entry) return;
    dispatch(entry.redo, { record: false });
    toast(`Redid “${entry.label}”`, { duration: 2000 });
  }, [dispatch, history]);

  const value = useMemo(
    () => ({ store, history, queue, dispatch, undo, redo, resync, isPublic, shareToken, realtime, uploads }),
    [store, history, queue, dispatch, undo, redo, resync, isPublic, shareToken, realtime, uploads],
  );

  return <BoardContext value={value}>{children}</BoardContext>;
}

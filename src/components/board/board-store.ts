import type { BoardEvent, BoardSnapshot } from "@/lib/types";
import {
  applyEvent,
  eventKey,
  stateFromSnapshot,
  type BoardState,
  type HistoryEntry,
} from "./board-state";

type Listener = () => void;

/**
 * Holds the board's client state and tells React when it changes
 * (read with useSyncExternalStore). It also knows which records have a change
 * of ours in flight: live events for those records wait until our change is
 * confirmed, so another person's older update can't make our card jump back.
 */
export class BoardStore {
  private state: BoardState;
  private listeners = new Set<Listener>();
  private pending = new Map<string, number>();
  private held = new Map<string, BoardEvent[]>();
  private detailListeners = new Map<string, Set<Listener>>();

  constructor(snapshot: BoardSnapshot) {
    this.state = stateFromSnapshot(snapshot);
  }

  getState = (): BoardState => this.state;

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  update(fn: (state: BoardState) => BoardState) {
    const next = fn(this.state);
    if (next === this.state) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  /** Marks records as having a change of ours on its way to the server. */
  begin(keys: string[]) {
    for (const key of keys) this.pending.set(key, (this.pending.get(key) ?? 0) + 1);
  }

  /** Our change was answered. Once nothing is in flight for a record, apply what we held back. */
  end(keys: string[]) {
    for (const key of keys) {
      const count = (this.pending.get(key) ?? 1) - 1;
      if (count > 0) {
        this.pending.set(key, count);
        continue;
      }
      this.pending.delete(key);
      const events = this.held.get(key);
      if (events) {
        this.held.delete(key);
        this.update((state) => events.reduce(applyEvent, state));
      }
    }
  }

  isPending(key: string) {
    return (this.pending.get(key) ?? 0) > 0;
  }

  /** Applies a live event from the server (or holds it back, see above). */
  receive(event: BoardEvent) {
    if (event.type === "card.details") {
      for (const listener of this.detailListeners.get(event.cardId) ?? []) listener();
      return;
    }
    const key = eventKey(event);
    if (key && this.isPending(key)) {
      this.held.set(key, [...(this.held.get(key) ?? []), event]);
      return;
    }
    this.update((state) => applyEvent(state, event));
  }

  /**
   * Replaces the state with a fresh snapshot from the server (after reconnecting,
   * or when asked to resync). Records with a change still in flight keep their
   * local version; the server's answer will settle them.
   */
  replace(snapshot: BoardSnapshot) {
    this.update((current) => {
      const next = stateFromSnapshot(snapshot);
      for (const key of this.pending.keys()) {
        const [kind, id] = key.split(":");
        if (kind === "card" && current.cards[id]) next.cards[id] = current.cards[id];
        if (kind === "list" && current.lists[id]) next.lists[id] = current.lists[id];
        if (kind === "label" && current.labels[id]) next.labels[id] = current.labels[id];
      }
      next.archivedCards = current.archivedCards;
      next.archivedLists = current.archivedLists;
      return next;
    });
  }

  /** Runs `listener` when someone changes the details (comments, checklists…) of a card. */
  onCardDetails(cardId: string, listener: Listener) {
    const set = this.detailListeners.get(cardId) ?? new Set();
    set.add(listener);
    this.detailListeners.set(cardId, set);
    return () => {
      set.delete(listener);
    };
  }

  /** Lets the open card dialog refresh after our own change too. */
  notifyCardDetails(cardId: string) {
    for (const listener of this.detailListeners.get(cardId) ?? []) listener();
  }
}

/** Undo and redo stacks of our own changes (other people's changes are never undone). */
export class History {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private listeners = new Set<Listener>();
  private snapshot = { canUndo: false, canRedo: false, undoLabel: null as string | null, redoLabel: null as string | null };

  static LIMIT = 50;

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  private changed() {
    this.snapshot = {
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      undoLabel: this.undoStack.at(-1)?.label ?? null,
      redoLabel: this.redoStack.at(-1)?.label ?? null,
    };
    for (const listener of this.listeners) listener();
  }

  push(entry: HistoryEntry) {
    this.undoStack = [...this.undoStack, entry].slice(-History.LIMIT);
    this.redoStack = [];
    this.changed();
  }

  popUndo(): HistoryEntry | undefined {
    const entry = this.undoStack.at(-1);
    if (!entry) return undefined;
    this.undoStack = this.undoStack.slice(0, -1);
    this.redoStack = [...this.redoStack, entry];
    this.changed();
    return entry;
  }

  popRedo(): HistoryEntry | undefined {
    const entry = this.redoStack.at(-1);
    if (!entry) return undefined;
    this.redoStack = this.redoStack.slice(0, -1);
    this.undoStack = [...this.undoStack, entry];
    this.changed();
    return entry;
  }
}

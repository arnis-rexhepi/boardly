import { createId } from "@/lib/ids";
import type { ActionResult } from "@/lib/types";
import { applyOptimistic, commandKeys, readRecord, writeRecord, type BoardState, type Command } from "./board-state";
import type { BoardStore } from "./board-store";

type QueueItem = { id: string; command: Command };

export type QueueStatus = { pending: number; offline: boolean };

type Options = {
  storageKey: string;
  store: BoardStore;
  /** Sends one command to the server. Throws on network failure. */
  send: (command: Command) => Promise<ActionResult<unknown>>;
  /** Writes the server's answer into the state. */
  settle: (state: BoardState, command: Command, data: unknown) => BoardState;
  onRejected: (command: Command, error: string) => void;
  /** Called once when the server keeps answering that nobody is signed in. The changes stay queued. */
  onSignedOut: () => void;
  /** Called after queued changes were delivered following a period offline. */
  onBackOnline: () => void;
};

/** A copy of the records a command touches, taken before it runs, so a rejected change can be undone. */
type Captured = { key: string; value: unknown }[];

const capture = (state: BoardState, keys: string[]): Captured =>
  keys.map((key) => ({ key, value: readRecord(state, key) }));

const restore = (state: BoardState, captured: Captured): BoardState =>
  captured.reduce((next, { key, value }) => writeRecord(next, key, value), state);

const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

/**
 * Sends changes to the server one at a time, in the order they were made.
 *
 * - Order matters: two quick moves of the same card must reach the server in sequence.
 * - It doubles as an offline outbox: when the network drops, changes stay queued
 *   (and are saved in localStorage) and are sent once the connection is back.
 * - A lapsed sign-in is treated the same way: the change waits instead of being lost.
 * - Every command is idempotent (ids are chosen by the client, toggles say "on"
 *   or "off" instead of "flip"), so sending one twice after a flaky connection is harmless.
 */
export class MutationQueue {
  private items: QueueItem[] = [];
  private captured = new Map<string, Captured>();
  private running = false;
  private offline = false;
  private wasOffline = false;
  private retryCount = 0;
  private signedOutAnswers = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private status: QueueStatus = { pending: 0, offline: false };

  constructor(private readonly options: Options) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getStatus = () => this.status;

  private emit() {
    this.status = { pending: this.items.length, offline: this.offline };
    for (const listener of this.listeners) listener();
  }

  private persist() {
    try {
      if (this.items.length > 0) localStorage.setItem(this.options.storageKey, JSON.stringify(this.items));
      else localStorage.removeItem(this.options.storageKey);
    } catch {
      // Private mode or full storage: the queue still works in memory.
    }
  }

  /** Loads changes left over from a previous visit (made offline, never delivered). */
  restoreSaved(apply: (command: Command) => void) {
    try {
      const saved = JSON.parse(localStorage.getItem(this.options.storageKey) ?? "[]") as QueueItem[];
      for (const item of saved) {
        apply(item.command);
        this.track(item);
      }
      if (saved.length > 0) {
        this.wasOffline = true;
        this.emit();
        void this.drain();
      }
    } catch {
      // Unreadable leftovers are dropped rather than retried forever.
      try {
        localStorage.removeItem(this.options.storageKey);
      } catch {
        // Storage isn't available at all; nothing to clean up.
      }
    }
  }

  private track(item: QueueItem) {
    this.items.push(item);
    this.options.store.begin(commandKeys(item.command));
  }

  /**
   * An answer shows records as they were before our later changes to them.
   * Puts those changes back on top, so the screen doesn't flash to an older value.
   */
  private reapplyWaiting(state: BoardState, keys: string[]): BoardState {
    for (const { id, command } of this.items) {
      const own = commandKeys(command);
      if (!own.some((key) => keys.includes(key))) continue;
      this.captured.set(id, capture(state, own));
      state = applyOptimistic(state, command);
    }
    return state;
  }

  /** Queues a command whose optimistic effect is about to be applied. Call before applying it. */
  enqueue(command: Command, stateBefore: BoardState) {
    const item = { id: createId(), command };
    this.captured.set(item.id, capture(stateBefore, commandKeys(command)));
    this.track(item);
    this.persist();
    this.emit();
    void this.drain();
  }

  /**
   * Resolves once a new card has reached the server (at once for cards that already did).
   * Until then the server doesn't know the card and would answer "not found".
   */
  whenCardCreated(cardId: string): Promise<void> {
    const isWaiting = () =>
      this.items.some(({ command }) => command.type === "createCard" && command.input.id === cardId);
    if (!isWaiting()) return Promise.resolve();
    return new Promise((resolve) => {
      const unsubscribe = this.subscribe(() => {
        if (isWaiting()) return;
        unsubscribe();
        resolve();
      });
    });
  }

  setOnline(online: boolean) {
    if (online && this.offline) {
      this.offline = false;
      this.retryCount = 0;
      this.emit();
      void this.drain();
    } else if (!online && !this.offline) {
      this.offline = true;
      this.wasOffline = true;
      this.emit();
    }
  }

  private scheduleRetry() {
    if (this.retryTimer) return;
    const delay = RETRY_DELAYS_MS[Math.min(this.retryCount, RETRY_DELAYS_MS.length - 1)];
    this.retryCount += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.drain();
    }, delay);
  }

  async drain() {
    if (this.running) return;
    // Only trust an explicit "offline": some environments don't report onLine at all.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.setOnline(false);
      return;
    }
    this.running = true;
    try {
      while (this.items.length > 0) {
        const item = this.items[0];
        let result: ActionResult<unknown>;
        try {
          result = await this.options.send(item.command);
        } catch {
          // Network failure: keep the change (and its optimistic effect) and try again later.
          this.offline = true;
          this.wasOffline = true;
          this.emit();
          this.scheduleRetry();
          return;
        }
        if (this.offline) {
          this.offline = false;
          this.retryCount = 0;
        }
        if (!result.ok && result.code === "UNAUTHENTICATED") {
          // Often just a gap while the sign-in renews itself, so try again before saying anything.
          this.signedOutAnswers += 1;
          if (this.signedOutAnswers === 2) this.options.onSignedOut();
          this.emit();
          this.scheduleRetry();
          return;
        }
        this.signedOutAnswers = 0;
        this.retryCount = 0;
        this.items.shift();
        this.persist();
        const keys = commandKeys(item.command);
        const captured = this.captured.get(item.id) ?? [];
        this.captured.delete(item.id);

        this.options.store.update((state) =>
          this.reapplyWaiting(
            // If the server said no (permissions, validation, record gone), put things back as they were.
            result.ok ? this.options.settle(state, item.command, result.data) : restore(state, captured),
            keys,
          ),
        );
        if (!result.ok) this.options.onRejected(item.command, result.error);
        this.options.store.end(keys);
        this.emit();
      }
    } finally {
      this.running = false;
    }
    if (this.wasOffline) {
      this.wasOffline = false;
      this.options.onBackOnline();
    }
  }

  dispose() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.listeners.clear();
  }
}

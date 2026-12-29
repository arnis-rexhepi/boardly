import type { LiveMap, LiveObject } from "@liveblocks/client";
import type { NoteColor } from "@/lib/constants";
import type { BoardEvent } from "@/lib/types";

/** A sticky note on the whiteboard. Positions are in canvas units, not screen pixels. */
export type Note = {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: NoteColor;
  authorId: string;
  /** Higher numbers are drawn on top; bumped when a note is picked up. */
  z: number;
};

declare global {
  interface Liveblocks {
    /** What each person shares live: where their cursor is and what they're looking at or editing. */
    Presence: {
      cursor: { x: number; y: number } | null;
      openCardId: string | null;
      editingCardId: string | null;
      selectedNoteId: string | null;
    };
    /** Shared, conflict-free storage. Only the whiteboard room uses it; board data lives in Postgres. */
    Storage: {
      notes: LiveMap<string, LiveObject<Note>>;
    };
    UserMeta: {
      id: string;
      info: { name: string; avatar?: string; color: string };
    };
    /** Messages the server broadcasts after saving a change. */
    RoomEvent: BoardEvent;
  }
}

export {};

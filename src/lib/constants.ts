/**
 * Visual options people can pick from. The keys are stored in the database;
 * the actual colors live in CSS (globals.css) so dark mode can adjust them.
 */

/** Used for labels and for card covers. */
export const LABEL_COLORS = [
  "green",
  "yellow",
  "orange",
  "red",
  "purple",
  "blue",
  "sky",
  "lime",
  "pink",
  "gray",
] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];

export const BOARD_BACKGROUNDS = [
  "slate",
  "jade",
  "ocean",
  "dusk",
  "clay",
  "sand",
  "moss",
  "plum",
] as const;
export type BoardBackground = (typeof BOARD_BACKGROUNDS)[number];

export const NOTE_COLORS = ["yellow", "pink", "blue", "green", "purple", "orange"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

export const REACTION_EMOJIS = ["👍", "🎉", "❤️", "👀", "🚀", "😄"] as const;

export const LIMITS = {
  boardTitle: 80,
  listTitle: 80,
  cardTitle: 300,
  labelName: 40,
  checklistTitle: 120,
  checklistItem: 300,
  comment: 5000,
  note: 1000,
  descriptionText: 50_000,
  attachmentBytes: 16 * 1024 * 1024,
} as const;

/**
 * Liveblocks room names. The prefix tells the auth endpoint what kind of room
 * it is, so it can check the right permission before letting anyone in.
 */
export const boardRoomId = (boardId: string) => `board:${boardId}`;
export const whiteboardRoomId = (boardId: string) => `whiteboard:${boardId}`;

/** Parses a room id back into its kind and board id. Returns null for unknown rooms. */
export function parseRoomId(roomId: string): { kind: "board" | "whiteboard"; boardId: string } | null {
  const match = /^(board|whiteboard):([0-9A-Za-z]{16})$/.exec(roomId);
  if (!match) return null;
  return { kind: match[1] as "board" | "whiteboard", boardId: match[2] };
}

/** Field name of a card's description inside the board room's shared Yjs document. */
export const descriptionField = (cardId: string) => `card-${cardId}`;

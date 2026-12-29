import type { UniqueIdentifier } from "@dnd-kit/core";

/** Which card ids sit in which list while a card is being dragged. */
export type Columns = Record<string, string[]>;

/** Droppable id of the area inside a list, so cards can be dropped into empty lists. */
export const BODY_PREFIX = "list-body:";

/** Which list a droppable id belongs to, using the drag-time columns. */
export function containerOf(columns: Columns, id: UniqueIdentifier): string | null {
  const key = String(id);
  if (key.startsWith(BODY_PREFIX)) return key.slice(BODY_PREFIX.length);
  if (key in columns) return key;
  return Object.keys(columns).find((listId) => columns[listId].includes(key)) ?? null;
}

/**
 * Where an arrow key takes a dragged card: up and down go to the next card in
 * the list, left and right to the same height in the next list. Returns the id
 * of the card (or empty list) to aim at, or null at the edge of the board.
 */
export function cardKeyboardTarget(
  columns: Columns,
  listOrder: string[],
  cardId: string,
  overId: string | null,
  key: string,
): string | null {
  const listId = containerOf(columns, cardId);
  if (!listId) return null;
  const cards = columns[listId];
  // While sorting within a list, the card's place is where it hovers, not where it started.
  const index = cards.indexOf(overId && cards.includes(overId) ? overId : cardId);

  if (key === "ArrowUp") return cards[index - 1] ?? null;
  if (key === "ArrowDown") return cards[index + 1] ?? null;

  const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0;
  const nextList = step ? listOrder[listOrder.indexOf(listId) + step] : undefined;
  if (!nextList) return null;
  const nextCards = columns[nextList] ?? [];
  return nextCards[Math.min(index, nextCards.length - 1)] ?? `${BODY_PREFIX}${nextList}`;
}

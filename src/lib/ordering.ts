import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";

/** Anything that has a fractional-index position. */
export type Positioned = { id: string; position: string };

/**
 * Compares order keys byte by byte. Never use localeCompare here: it uses
 * language rules and would sort "a" and "B" differently from Postgres' "C" collation.
 */
export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sorts items by position, breaking (impossible in theory) ties by id so every client agrees. */
export function sortByPosition<T extends Positioned>(items: readonly T[]): T[] {
  return [...items].sort((x, y) => compareKeys(x.position, y.position) || compareKeys(x.id, y.id));
}

/**
 * Returns the order key that places an item right after `afterId` in `siblings`
 * (or first when `afterId` is null). Only the moved item gets a new key, so a
 * move never renumbers the rest of the list.
 *
 * `siblings` may include the item being moved; it is ignored.
 * If `afterId` is no longer in the list (someone moved it away meanwhile),
 * the item goes to the end so the move still succeeds.
 */
export function positionAfter(
  siblings: readonly Positioned[],
  afterId: string | null,
  movingId?: string,
): string {
  const ordered = sortByPosition(siblings.filter((s) => s.id !== movingId));

  if (afterId === null) {
    return generateKeyBetween(null, ordered[0]?.position ?? null);
  }

  const index = ordered.findIndex((s) => s.id === afterId);
  if (index === -1) {
    return positionAtEnd(ordered);
  }
  const before = ordered[index].position;
  const after = ordered[index + 1]?.position ?? null;
  return generateKeyBetween(before, after);
}

/** Returns a key after every sibling. */
export function positionAtEnd(siblings: readonly Positioned[]): string {
  const ordered = sortByPosition(siblings);
  return generateKeyBetween(ordered.at(-1)?.position ?? null, null);
}

/** Returns `count` evenly spaced keys for a brand-new list of items. */
export function initialPositions(count: number): string[] {
  return generateNKeysBetween(null, null, count);
}

/**
 * Given the order of items as the user sees it after a drop, returns the id of
 * the item just above `movedId`, or null when it is now first.
 */
export function neighbourAbove(orderedIds: readonly string[], movedId: string): string | null {
  const index = orderedIds.indexOf(movedId);
  return index > 0 ? orderedIds[index - 1] : null;
}

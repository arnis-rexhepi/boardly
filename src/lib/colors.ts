/** The brand green, for places that can't use CSS colors: emails and the phone's browser bar. */
export const PINE = "#0e4a38";

const PALETTE = ["#E5484D", "#F76B15", "#E2A336", "#46A758", "#12A594", "#0090FF", "#6E56CF", "#D6409F"];

/** A stable color per user, used for cursors, avatars without photos and edit indicators. */
export function colorForUser(userId: string): string {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

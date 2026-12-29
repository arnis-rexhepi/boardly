const PALETTE = ["#E5484D", "#F76B15", "#E2A336", "#46A758", "#12A594", "#0090FF", "#6E56CF", "#D6409F"];

/** A stable color per user, used for cursors, avatars without photos and edit indicators. */
export function colorForUser(userId: string): string {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

/** Up to two initials from a display name. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase();
}

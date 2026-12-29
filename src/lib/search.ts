/**
 * Turns what someone typed into a Postgres prefix query, so "desi rev" finds
 * "Design review" while they are still typing. Everything except letters and
 * digits is dropped, which also makes the query safe to pass to to_tsquery.
 * Returns null when nothing searchable is left.
 */
export function toPrefixTsQuery(input: string): string | null {
  const words = input
    .normalize("NFKC")
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
  if (words.length === 0) return null;
  return words.map((word) => `${word}:*`).join(" & ");
}

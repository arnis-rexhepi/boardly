/**
 * Mentions are stored inside plain-text comments as `@[Display Name](userId)`.
 * Keeping the user id in the text means a rename never breaks old mentions,
 * and the server can find who to notify without trusting a separate list from the client.
 */
const MENTION_PATTERN = /@\[([^\]\n]{1,80})\]\(([A-Za-z0-9_]{1,64})\)/g;

export type CommentSegment = { kind: "text"; text: string } | { kind: "mention"; name: string; userId: string };

/** Builds the stored token for a mention. Brackets are stripped from the name so the token stays parseable. */
export function mentionToken(name: string, userId: string): string {
  return `@[${name.replace(/[[\]()\n]/g, "").slice(0, 80)}](${userId})`;
}

/** Returns the unique user ids mentioned in a comment body, in order of first appearance. */
export function parseMentions(body: string): string[] {
  const ids = new Set<string>();
  for (const match of body.matchAll(MENTION_PATTERN)) ids.add(match[2]);
  return [...ids];
}

/** Splits a comment body into text and mention pieces for rendering. */
export function splitMentions(body: string): CommentSegment[] {
  const segments: CommentSegment[] = [];
  let last = 0;
  for (const match of body.matchAll(MENTION_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ kind: "text", text: body.slice(last, index) });
    segments.push({ kind: "mention", name: match[1], userId: match[2] });
    last = index + match[0].length;
  }
  if (last < body.length) segments.push({ kind: "text", text: body.slice(last) });
  return segments;
}

/** Turns mention tokens into readable "@Name" text, for emails and previews. */
export function mentionsToPlainText(body: string): string {
  return body.replace(MENTION_PATTERN, (_, name: string) => `@${name}`);
}

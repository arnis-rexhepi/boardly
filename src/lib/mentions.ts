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

/**
 * Mentions these people in a plain-text comment. Where the text already says
 * "@Jane Smith", that becomes the mention; anyone else is added at the start.
 */
export function addMentions(text: string, people: { id: string; name: string }[]): string {
  // Longest name first, so "@Jane Smith" isn't taken for "@Jane".
  const byLength = [...people].sort((a, b) => b.name.length - a.name.length);
  const tokens = byLength.map((person) => mentionToken(person.name, person.id));
  const missing: string[] = [];
  let body = text.replaceAll("\u0000", "");
  byLength.forEach((person, index) => {
    // A stand-in keeps a shorter name from matching inside a mention that was just added.
    const found = body.includes(`@${person.name}`);
    if (found) body = body.replaceAll(`@${person.name}`, `\u0000${index}\u0000`);
    else missing.push(tokens[index]);
  });
  body = body.replace(/\u0000(\d+)\u0000/g, (_, index: string) => tokens[Number(index)]);
  return [...missing, body].join(" ");
}

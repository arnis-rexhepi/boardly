/** Minimal shape of a ProseMirror/Tiptap JSON node. */
export type PmNode = { type?: string; text?: string; content?: PmNode[] };

const BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "codeBlock",
  "listItem",
  "taskItem",
  "horizontalRule",
]);

/**
 * Flattens a rich-text document into plain text, one block per line.
 * Used to make descriptions searchable and to show them in emails.
 */
export function proseMirrorToText(node: PmNode | null | undefined): string {
  if (!node) return "";
  const lines: string[] = [];
  let current = "";

  const walk = (n: PmNode) => {
    if (n.type === "text" && n.text) current += n.text;
    if (n.type === "hardBreak") current += "\n";
    for (const child of n.content ?? []) walk(child);
    if (n.type && BLOCK_TYPES.has(n.type) && current.length > 0) {
      lines.push(current);
      current = "";
    }
  };
  walk(node);
  if (current.length > 0) lines.push(current);
  return lines.join("\n").trim();
}

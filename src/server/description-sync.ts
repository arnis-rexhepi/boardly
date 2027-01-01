import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { yXmlFragmentToProsemirrorJSON } from "y-prosemirror";
import * as Y from "yjs";
import { LIMITS } from "@/lib/constants";
import { proseMirrorToText } from "@/lib/prosemirror-text";
import { boardRoomId, descriptionField } from "@/lib/rooms";
import { db } from "./db";
import { cards } from "./db/schema";
import { liveblocks } from "./liveblocks";

const FIELD_PREFIX = descriptionField("");

/**
 * Copies card descriptions from Liveblocks (where people edit them together)
 * into Postgres, so search, emails and the public page can use them.
 *
 * Runs from the Liveblocks webhook in production and when an open card is closed,
 * so it also works locally where webhooks can't reach the dev server.
 * Returns the ids of cards whose description changed.
 */
export async function syncDescriptions(boardId: string, onlyCardIds?: string[]): Promise<string[]> {
  if (!liveblocks) return [];

  let update: ArrayBuffer;
  try {
    update = await liveblocks.getYjsDocumentAsBinaryUpdate(boardRoomId(boardId));
  } catch {
    // The room doesn't exist yet: nobody has edited a description on this board.
    return [];
  }
  const doc = new Y.Doc();
  Y.applyUpdate(doc, new Uint8Array(update));

  const cardIds = (onlyCardIds ?? [...doc.share.keys()].filter((key) => key.startsWith(FIELD_PREFIX)).map((key) => key.slice(FIELD_PREFIX.length)));
  if (cardIds.length === 0) return [];

  const rows = await db
    .select({ id: cards.id, descriptionText: cards.descriptionText })
    .from(cards)
    .where(and(eq(cards.boardId, boardId), inArray(cards.id, cardIds)));

  const changed: string[] = [];
  for (const row of rows) {
    const field = descriptionField(row.id);
    if (!doc.share.has(field)) continue;
    const json = yXmlFragmentToProsemirrorJSON(doc.getXmlFragment(field));
    const text = proseMirrorToText(json).slice(0, LIMITS.descriptionText);
    if (text === row.descriptionText) continue;
    await db.update(cards).set({ descriptionText: text, descriptionJson: json }).where(eq(cards.id, row.id));
    changed.push(row.id);
  }
  doc.destroy();
  return changed;
}

import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { toPrefixTsQuery } from "@/lib/search";
import type { SearchResult } from "@/lib/types";
import { searchInput } from "@/lib/validation";
import { myWorkspaceIds, requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { boards, cards, lists, workspaces } from "@/server/db/schema";
import { jsonRoute } from "@/server/http";

/** Searches boards and cards across every workspace the user belongs to. */
export async function GET(request: Request) {
  return jsonRoute(async (): Promise<SearchResult[]> => {
    const user = await requireUser();
    const parsed = searchInput.safeParse({ q: new URL(request.url).searchParams.get("q") ?? "" });
    const query = parsed.success ? toPrefixTsQuery(parsed.data.q) : null;
    if (!query) return [];

    const workspaceIds = await myWorkspaceIds(user.id);
    if (workspaceIds.length === 0) return [];
    const tsQuery = sql`to_tsquery('simple', ${query})`;

    const [boardRows, cardRows] = await Promise.all([
      db
        .select({
          id: boards.id,
          title: boards.title,
          background: boards.background,
          workspaceName: workspaces.name,
        })
        .from(boards)
        .innerJoin(workspaces, eq(workspaces.id, boards.workspaceId))
        .where(and(inArray(boards.workspaceId, workspaceIds), isNull(boards.archivedAt), sql`${boards.search} @@ ${tsQuery}`))
        .orderBy(desc(boards.updatedAt))
        .limit(5),
      db
        .select({
          id: cards.id,
          boardId: cards.boardId,
          title: cards.title,
          boardTitle: boards.title,
          listTitle: lists.title,
          snippet: sql<string | null>`case when ${cards.descriptionText} <> '' then ts_headline('simple', ${cards.descriptionText}, ${tsQuery}, 'MaxWords=18, MinWords=6, StartSel=«, StopSel=»') end`,
        })
        .from(cards)
        .innerJoin(boards, eq(boards.id, cards.boardId))
        .innerJoin(lists, eq(lists.id, cards.listId))
        .where(
          and(
            inArray(boards.workspaceId, workspaceIds),
            isNull(boards.archivedAt),
            isNull(cards.archivedAt),
            isNull(lists.archivedAt),
            sql`${cards.search} @@ ${tsQuery}`,
          ),
        )
        .orderBy(sql`ts_rank(${cards.search}, ${tsQuery}) desc`, desc(cards.updatedAt))
        .limit(15),
    ]);

    return [
      ...boardRows.map((b) => ({ kind: "board" as const, ...b })),
      ...cardRows.map((c) => ({ kind: "card" as const, ...c })),
    ];
  });
}

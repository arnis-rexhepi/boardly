import type { SearchResult } from "@/lib/types";
import { searchInput } from "@/lib/validation";
import { requireUser } from "@/server/auth";
import { jsonRoute } from "@/server/http";
import { searchEverything } from "@/server/search";

/** Searches boards and cards across every workspace the user belongs to. */
export async function GET(request: Request) {
  return jsonRoute(async (): Promise<SearchResult[]> => {
    const user = await requireUser();
    const parsed = searchInput.safeParse({ q: new URL(request.url).searchParams.get("q") ?? "" });
    return parsed.success ? searchEverything(user.id, parsed.data.q) : [];
  });
}

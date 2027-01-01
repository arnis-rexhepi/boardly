"use client";

import { LayoutGridIcon, Loader2Icon, SearchIcon, SquareStackIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { fetchJson } from "@/lib/fetch-json";
import type { SearchResult } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Highlights the «matched» parts of a search snippet returned by Postgres. */
function Snippet({ text }: { text: string }) {
  const parts = text.split(/(«[^»]*»)/g);
  return (
    <span className="line-clamp-1 text-xs text-muted-foreground">
      {parts.map((part, i) =>
        part.startsWith("«") ? (
          <mark key={i} className="rounded-sm bg-brand/15 px-0.5 text-foreground">
            {part.slice(1, -1)}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </span>
  );
}

/** ⌘K search across every board and card you can see. `compact` shows only the icon. */
export function SearchCommand({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query.trim(), 180);
  // Each answer remembers the query it belongs to, so "loading" is simply "no answer for this query yet".
  const [answer, setAnswer] = useState<{ query: string; results: SearchResult[]; failed: boolean } | null>(null);
  const current = debounced && answer?.query === debounced ? answer : null;
  const results = current?.results ?? [];
  const state = !debounced ? "idle" : !current ? "loading" : current.failed ? "error" : "idle";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!debounced) return;
    const controller = new AbortController();
    fetchJson<SearchResult[]>(`/api/search?q=${encodeURIComponent(debounced)}`, { signal: controller.signal })
      .then((data) => setAnswer({ query: debounced, results: data, failed: false }))
      .catch((error: Error) => {
        if (error.name !== "AbortError") setAnswer({ query: debounced, results: [], failed: true });
      });
    return () => controller.abort();
  }, [debounced]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    // Search results point at dynamic board/card URLs.
    router.push(href as Parameters<typeof router.push>[0]);
  };

  const boards = results.filter((r) => r.kind === "board");
  const cards = results.filter((r) => r.kind === "card");

  return (
    <>
      {compact ? null : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="hidden h-9 w-60 items-center gap-2 rounded-xl bg-white/12 px-3 text-sm outline-none transition-colors hover:bg-white/18 focus-visible:ring-2 focus-visible:ring-ring md:flex"
        >
          <SearchIcon className="size-4" />
          <span className="flex-1 text-left">Search</span>
          <Kbd>⌘K</Kbd>
        </button>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className={cn(
          "flex size-8 items-center justify-center rounded-lg outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring",
          !compact && "md:hidden",
        )}
      >
        <SearchIcon className="size-4" />
      </button>

      <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Search boards and cards" className="sm:max-w-xl">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search boards and cards…" value={query} onValueChange={setQuery} />
          <CommandList className="max-h-[min(60vh,420px)]">
            {state === "loading" && results.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" /> Searching…
              </div>
            ) : null}
            {state === "error" ? (
              <div className="py-8 text-center text-sm text-destructive">Search failed. Try again in a moment.</div>
            ) : null}
            {state === "idle" && debounced && results.length === 0 ? (
              <CommandEmpty>Nothing matches “{debounced}”.</CommandEmpty>
            ) : null}
            {!debounced ? (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                Type to search card titles, descriptions and boards.
              </div>
            ) : null}
            {boards.length > 0 ? (
              <CommandGroup heading="Boards">
                {boards.map((board) => (
                  <CommandItem key={board.id} value={`board-${board.id}`} onSelect={() => go(`/b/${board.id}`)} className="gap-3">
                    <span data-bg={board.background} className="board-bg size-5 shrink-0 rounded border" />
                    <span className="flex-1 truncate">{board.title}</span>
                    <span className="text-xs text-muted-foreground">{board.workspaceName}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {cards.length > 0 ? (
              <CommandGroup heading="Cards">
                {cards.map((card) => (
                  <CommandItem
                    key={card.id}
                    value={`card-${card.id}`}
                    onSelect={() => go(`/b/${card.boardId}?card=${card.id}`)}
                    className="items-start gap-3"
                  >
                    <SquareStackIcon className="mt-0.5 size-4 text-muted-foreground" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate">{card.title}</span>
                      {card.snippet ? <Snippet text={card.snippet} /> : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <LayoutGridIcon className="size-3" />
                      <span className="max-w-[9rem] truncate">{card.boardTitle}</span>
                      <span aria-hidden>·</span>
                      <span className="max-w-[6rem] truncate">{card.listTitle}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

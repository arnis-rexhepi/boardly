"use client";

import { ArchiveRestoreIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/shared/relative-time";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { describeActivity } from "@/lib/activity-format";
import { fetchJson } from "@/lib/fetch-json";
import type { ActivityDto } from "@/lib/types";
import { restoreCard } from "@/server/actions/cards";
import { restoreList } from "@/server/actions/lists";
import { useBoard, useBoardContext, useCan } from "./board-provider";
import { useBoardUi } from "./board-ui";

type Load<T> = { status: "loading" } | { status: "error"; error: string } | { status: "ready"; data: T };

/** Fetches JSON whenever `enabled` turns on, and again whenever `version` changes. */
function useFetch<T>(url: string, enabled: boolean, version: number): Load<T> {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetchJson<T>(url, { cache: "no-store" })
      .then((data) => !cancelled && setState({ status: "ready", data }))
      .catch((error: Error) => !cancelled && setState({ status: "error", error: error.message }));
    return () => {
      cancelled = true;
    };
  }, [url, enabled, version]);
  return state;
}

function ListSkeleton() {
  return (
    <div className="space-y-4 p-1" aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="size-6 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Side panel with everything that happened on the board, newest first. */
export function ActivitySheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const boardId = useBoard((s) => s.board.id);
  const members = useBoard((s) => s.members);
  const cards = useBoard((s) => s.cards);
  const { openCard } = useBoardUi();
  // Loads again each time the panel opens, because `open` is part of the request's inputs.
  const state = useFetch<ActivityDto[]>(`/api/boards/${boardId}/activity`, open, 0);
  const nameOf = (id: string | null | undefined) => members.find((m) => m.id === id)?.name ?? "Someone";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Activity</SheetTitle>
          <SheetDescription>Everything that happened on this board.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {state.status === "loading" ? <ListSkeleton /> : null}
          {state.status === "error" ? <p className="text-sm text-destructive">{state.error}</p> : null}
          {state.status === "ready" && state.data.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No activity yet</EmptyTitle>
                <EmptyDescription>Changes to lists and cards will show up here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}
          {state.status === "ready" ? (
            <ol className="space-y-4">
              {state.data.map((entry) => {
                const actor = members.find((m) => m.id === entry.actorId);
                const card = entry.cardId ? cards[entry.cardId] : undefined;
                const withTitle = card && !entry.data.title ? { ...entry, data: { ...entry.data, title: card.title } } : entry;
                return (
                  <li key={entry.id} className="flex gap-3 text-sm">
                    <UserAvatar user={actor ?? { id: entry.actorId ?? "gone", name: "Former member" }} size="sm" />
                    <div className="min-w-0 flex-1 leading-snug">
                      <span className="font-semibold">{actor?.name ?? "Someone"}</span> {describeActivity(withTitle, nameOf)}
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <RelativeTime date={entry.createdAt} />
                        {card ? (
                          <button
                            type="button"
                            className="font-medium text-foreground/80 underline-offset-2 hover:underline"
                            onClick={() => {
                              onOpenChange(false);
                              openCard(card.id);
                            }}
                          >
                            Open card
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

type Archived = {
  cards: { id: string; title: string; listId: string; archivedAt: string }[];
  lists: { id: string; title: string; archivedAt: string }[];
};

/** Archived cards and lists, with a way to bring them back. */
export function ArchiveSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { resync } = useBoardContext();
  const boardId = useBoard((s) => s.board.id);
  const canEdit = useCan("board:edit");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const state = useFetch<Archived>(`/api/boards/${boardId}/archived`, open, version);

  const restore = async (kind: "card" | "list", id: string) => {
    setBusy(id);
    const result = kind === "card" ? await restoreCard({ cardId: id }) : await restoreList({ listId: id });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(kind === "card" ? "Card restored" : "List restored");
    // A restored list brings its cards back too, so reload the whole board.
    await resync();
    setVersion((v) => v + 1);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Archived items</SheetTitle>
          <SheetDescription>Archived cards and lists stay here until you restore them.</SheetDescription>
        </SheetHeader>
        <Tabs defaultValue="cards" className="flex-1 overflow-hidden px-4 py-4">
          <TabsList className="w-full">
            <TabsTrigger value="cards">Cards</TabsTrigger>
            <TabsTrigger value="lists">Lists</TabsTrigger>
          </TabsList>
          {(["cards", "lists"] as const).map((tab) => (
            <TabsContent key={tab} value={tab} className="mt-3 overflow-y-auto">
              {state.status === "loading" ? <ListSkeleton /> : null}
              {state.status === "error" ? <p className="text-sm text-destructive">{state.error}</p> : null}
              {state.status === "ready" && state.data[tab].length === 0 ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>No archived {tab}</EmptyTitle>
                    <EmptyDescription>Archive a {tab === "cards" ? "card" : "list"} to tidy the board without losing it.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : null}
              {state.status === "ready" ? (
                <ul className="space-y-1.5">
                  {state.data[tab].map((item) => (
                    <li key={item.id} className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{item.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Archived <RelativeTime date={item.archivedAt} />
                        </p>
                      </div>
                      {canEdit ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy === item.id}
                          onClick={() => void restore(tab === "cards" ? "card" : "list", item.id)}
                        >
                          <ArchiveRestoreIcon /> Restore
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </TabsContent>
          ))}
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

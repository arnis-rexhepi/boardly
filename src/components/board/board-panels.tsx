"use client";

import { ArchiveRestoreIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/shared/relative-time";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchJson } from "@/lib/fetch-json";
import type { ActivityDto } from "@/lib/types";
import { restoreCard } from "@/server/actions/cards";
import { restoreList } from "@/server/actions/lists";
import { ActivityItem } from "./activity-item";
import { useBoard, useBoardContext, useCan } from "./board-provider";
import { useBoardUi } from "./board-ui";

type Load<T> = { status: "loading" } | { status: "error"; error: string } | { status: "ready"; data: T };

/** Fetches JSON each time `enabled` turns on, and again whenever `version` changes. */
function useFetch<T>(url: string, enabled: boolean, version = 0): Load<T> {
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

/** Shows a skeleton while loading and a message when that fails; `children` draws the result. */
function Loaded<T>({ state, children }: { state: Load<T>; children: (data: T) => React.ReactNode }) {
  if (state.status === "loading") return <ListSkeleton />;
  if (state.status === "error") return <p className="text-sm text-destructive">{state.error}</p>;
  return children(state.data);
}

function NothingHere({ title, text }: { title: string; text: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

type PanelProps = { open: boolean; onOpenChange: (open: boolean) => void };

function Panel({ title, text, children, ...props }: PanelProps & { title: string; text: string; children: React.ReactNode }) {
  return (
    <Sheet {...props}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{text}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** Side panel with everything that happened on the board, newest first. */
export function ActivitySheet({ open, onOpenChange }: PanelProps) {
  const boardId = useBoard((s) => s.board.id);
  const cards = useBoard((s) => s.cards);
  const { openCard } = useBoardUi();
  const state = useFetch<ActivityDto[]>(`/api/boards/${boardId}/activity`, open);

  return (
    <Panel open={open} onOpenChange={onOpenChange} title="Activity" text="Everything that happened on this board.">
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <Loaded state={state}>
          {(entries) =>
            entries.length === 0 ? (
              <NothingHere title="No activity yet" text="Changes to lists and cards will show up here." />
            ) : (
              <ol className="space-y-4">
                {entries.map((entry) => {
                  const card = entry.cardId ? cards[entry.cardId] : undefined;
                  return (
                    <ActivityItem key={entry.id} entry={card ? { ...entry, data: { title: card.title, ...entry.data } } : entry}>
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
                    </ActivityItem>
                  );
                })}
              </ol>
            )
          }
        </Loaded>
      </div>
    </Panel>
  );
}

type Archived = {
  cards: { id: string; title: string; listId: string; archivedAt: string }[];
  lists: { id: string; title: string; archivedAt: string }[];
};

/** Archived cards and lists, with a way to bring them back. */
export function ArchiveSheet({ open, onOpenChange }: PanelProps) {
  const { resync } = useBoardContext();
  const boardId = useBoard((s) => s.board.id);
  const canEdit = useCan("board:edit");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const state = useFetch<Archived>(`/api/boards/${boardId}/archived`, open, version);

  const restore = async (kind: keyof Archived, id: string) => {
    setBusy(id);
    const result = kind === "cards" ? await restoreCard({ cardId: id }) : await restoreList({ listId: id });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(kind === "cards" ? "Card restored" : "List restored");
    // A restored list brings its cards back too, so reload the whole board.
    await resync();
    setVersion((v) => v + 1);
  };

  return (
    <Panel
      open={open}
      onOpenChange={onOpenChange}
      title="Archived items"
      text="Archived cards and lists stay here until you restore them."
    >
      <Tabs defaultValue="cards" className="flex-1 overflow-hidden px-4 py-4">
        <TabsList className="w-full">
          <TabsTrigger value="cards">Cards</TabsTrigger>
          <TabsTrigger value="lists">Lists</TabsTrigger>
        </TabsList>
        {(["cards", "lists"] as const).map((kind) => (
          <TabsContent key={kind} value={kind} className="mt-3 overflow-y-auto">
            <Loaded state={state}>
              {(archived) =>
                archived[kind].length === 0 ? (
                  <NothingHere
                    title={`No archived ${kind}`}
                    text={`Archive a ${kind === "cards" ? "card" : "list"} to tidy the board without losing it.`}
                  />
                ) : (
                  <ul className="space-y-1.5">
                    {archived[kind].map((item) => (
                      <li key={item.id} className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{item.title}</p>
                          <p className="text-xs text-muted-foreground">
                            Archived <RelativeTime date={item.archivedAt} />
                          </p>
                        </div>
                        {canEdit ? (
                          <Button size="sm" variant="outline" disabled={busy === item.id} onClick={() => void restore(kind, item.id)}>
                            <ArchiveRestoreIcon /> Restore
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )
              }
            </Loaded>
          </TabsContent>
        ))}
      </Tabs>
    </Panel>
  );
}

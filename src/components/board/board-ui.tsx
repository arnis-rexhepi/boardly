"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { createContext, use, useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { EMPTY_FILTERS, matchesFilters, pruneFilters, type CardFilters } from "@/lib/filters";
import { createId } from "@/lib/ids";
import { shallowEqual, useBoard, useBoardContext } from "./board-provider";

type BoardUiValue = {
  openCardId: string | null;
  openCard: (cardId: string) => void;
  closeCard: () => void;
  filters: CardFilters;
  setFilters: (filters: CardFilters) => void;
};

const BoardUiContext = createContext<BoardUiValue | null>(null);

export function useBoardUi() {
  const value = use(BoardUiContext);
  if (!value) throw new Error("useBoardUi must be used inside <BoardUiProvider>");
  return value;
}

/**
 * View state that isn't board data: which card is open and the active filters.
 * The open card lives in the URL (?card=…), so links and notification emails can open it.
 */
export function BoardUiProvider({ children }: { children: React.ReactNode }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const openCardId = searchParams.get("card");
  const [chosenFilters, setFilters] = useState<CardFilters>(EMPTY_FILTERS);
  const labelIds = useBoard((s) => Object.keys(s.labels), shallowEqual);
  const memberIds = useBoard((s) => s.members.filter((m) => m.role !== "guest").map((m) => m.id), shallowEqual);
  const filters = useMemo(() => pruneFilters(chosenFilters, labelIds, memberIds), [chosenFilters, labelIds, memberIds]);

  // Native history calls keep Next's router in sync without a server round trip.
  const openCard = useCallback(
    (cardId: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("card", cardId);
      window.history.pushState(null, "", `${pathname}?${params.toString()}`);
    },
    [pathname, searchParams],
  );

  const closeCard = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("card");
    const query = params.toString();
    window.history.pushState(null, "", query ? `${pathname}?${query}` : pathname);
  }, [pathname, searchParams]);

  const value = useMemo(
    () => ({ openCardId, openCard, closeCard, filters, setFilters }),
    [openCardId, openCard, closeCard, filters],
  );
  return <BoardUiContext value={value}>{children}</BoardUiContext>;
}

/** Adds a card, and says so when the active filters hide it, so it doesn't look lost. */
export function useAddCard() {
  const { store, dispatch } = useBoardContext();
  const { filters, setFilters } = useBoardUi();
  return (input: { listId: string; title: string; afterCardId?: string | null }) => {
    const id = createId();
    dispatch({ type: "createCard", input: { id, ...input } });
    const card = store.getState().cards[id];
    if (card && !matchesFilters(card, filters)) {
      toast("Card added, but your filters hide it", {
        id: "card-hidden-by-filters",
        action: { label: "Clear filters", onClick: () => setFilters(EMPTY_FILTERS) },
      });
    }
  };
}

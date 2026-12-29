"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { fetchJson } from "@/lib/fetch-json";
import type { ActionResult, CardDetails, CardSummary } from "@/lib/types";
import { useBoardContext } from "../board-provider";
import { upsertCard } from "../board-state";

type DetailsState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; details: CardDetails };

/** The fields of the detailed card that make up its tile on the board. */
function toSummary(card: CardDetails["card"]): CardSummary {
  const { descriptionText: _text, descriptionJson: _json, createdAt: _at, createdById: _by, archived: _archived, ...summary } =
    card;
  return summary;
}

/**
 * Loads a card's details (checklists, attachments, comments, history) and
 * reloads them whenever anyone changes them. `run` calls a server action with
 * an optional optimistic change, then reloads, so the dialog always ends up
 * showing what the server saved.
 */
export function useCardDetails(cardId: string) {
  const { store, queue, shareToken } = useBoardContext();
  const [state, setState] = useState<DetailsState>({ status: "loading" });
  const latest = useRef(0);

  const load = useCallback(async () => {
    // Several reloads can overlap; only the newest answer is used.
    const request = ++latest.current;
    try {
      // A card can be opened the moment it is added, before it is saved.
      await queue.whenCardCreated(cardId);
      const url = shareToken ? `/api/share/${shareToken}/cards/${cardId}` : `/api/cards/${cardId}`;
      const details = await fetchJson<CardDetails>(url, { cache: "no-store" });
      if (request !== latest.current) return;
      setState({ status: "ready", details });
      if (!details.card.archived) store.update((s) => upsertCard(s, toSummary(details.card)));
    } catch (error) {
      if (request !== latest.current) return;
      setState((current) =>
        // Keep showing what we have if a background reload fails.
        current.status === "ready" ? current : { status: "error", error: (error as Error).message },
      );
    }
  }, [cardId, queue, shareToken, store]);

  useEffect(() => {
    void load();
    return store.onCardDetails(cardId, () => void load());
  }, [cardId, load, store]);

  const update = useCallback((change: (details: CardDetails) => CardDetails) => {
    setState((current) => (current.status === "ready" ? { status: "ready", details: change(current.details) } : current));
  }, []);

  const run = useCallback(
    async <T>(
      action: (input: unknown) => Promise<ActionResult<T>>,
      input: unknown,
      optimistic?: (details: CardDetails) => CardDetails,
    ): Promise<T | null> => {
      if (optimistic) update(optimistic);
      const result = await action(input).catch(
        (): ActionResult<T> => ({ ok: false, error: "Couldn't reach the server. Try again.", code: "NETWORK" }),
      );
      if (!result.ok) toast.error(result.error);
      void load();
      return result.ok ? result.data : null;
    },
    [load, update],
  );

  return { state, reload: load, run, update };
}

export type CardDetailsApi = ReturnType<typeof useCardDetails>;

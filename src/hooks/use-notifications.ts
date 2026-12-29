"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchJson } from "@/lib/fetch-json";
import type { NotificationDto } from "@/lib/types";
import { markNotificationsRead } from "@/server/actions/notifications";

type State = { items: NotificationDto[]; unread: number; status: "loading" | "ready" | "error" };

const POLL_MS = 30_000;

/** Your notifications, refreshed every 30 seconds and whenever the tab regains focus. */
export function useNotifications() {
  const [state, setState] = useState<State>({ items: [], unread: 0, status: "loading" });

  const refresh = useCallback(
    () =>
      fetchJson<{ items: NotificationDto[]; unread: number }>("/api/notifications").then(
        (data) => setState({ ...data, status: "ready" }),
        // Keep showing what we have if a background refresh fails.
        () => setState((s) => ({ ...s, status: s.items.length ? "ready" : "error" })),
      ),
    [],
  );

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  const markRead = useCallback(async (ids?: string[]) => {
    const now = new Date().toISOString();
    // Update the UI first; the server call is just bookkeeping.
    setState((s) => {
      const items = s.items.map((n) => (!n.readAt && (!ids || ids.includes(n.id)) ? { ...n, readAt: now } : n));
      return { ...s, items, unread: items.filter((n) => !n.readAt).length };
    });
    await markNotificationsRead({ ids });
  }, []);

  return { ...state, refresh, markRead };
}

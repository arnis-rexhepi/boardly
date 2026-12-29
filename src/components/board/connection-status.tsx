"use client";

import { CloudOffIcon, Loader2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { useQueueStatus } from "./board-provider";
import { usePresence } from "./realtime";

/**
 * A small floating notice when the connection drops or changes are waiting to
 * be saved. Stays hidden in the normal case, so it never adds noise.
 */
export function ConnectionStatus() {
  const { pending, offline } = useQueueStatus();
  const { enabled, connection } = usePresence();
  const reconnecting = enabled && (connection === "reconnecting" || connection === "disconnected");
  // Saving usually takes a moment; only mention it if it takes a while.
  const [slow, setSlow] = useState(false);

  const busy = pending > 0;
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), 1500);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);

  let message: React.ReactNode = null;
  if (offline) {
    message = (
      <>
        <CloudOffIcon className="size-4" />
        You&apos;re offline.{" "}
        {pending > 0 ? `${pending} change${pending === 1 ? "" : "s"} will sync when you're back.` : "Changes will sync when you're back."}
      </>
    );
  } else if (reconnecting) {
    message = (
      <>
        <Loader2Icon className="size-4 animate-spin" />
        Reconnecting…
      </>
    );
  } else if (slow && pending > 0) {
    message = (
      <>
        <Loader2Icon className="size-4 animate-spin" />
        Saving {pending} change{pending === 1 ? "" : "s"}…
      </>
    );
  }

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {message ? (
        <div className="flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background shadow-lift animate-in fade-in-0 slide-in-from-bottom-2">
          {message}
        </div>
      ) : null}
    </div>
  );
}

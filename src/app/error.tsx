"use client";

import { useEffect } from "react";
import { MessageScreen } from "@/components/shared/message-screen";
import { Button } from "@/components/ui/button";

/** Shown when a page fails to load, with a way to try again. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <MessageScreen title="Something went wrong" text="This page didn't load. Try again, and if it keeps happening, come back in a few minutes.">
      <Button size="xl" onClick={() => retry()}>Try again</Button>
    </MessageScreen>
  );
}

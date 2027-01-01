import type { Metadata } from "next";
import Link from "next/link";
import { MessageScreen } from "@/components/shared/message-screen";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

/** Shown for unknown pages, switched-off share links and boards the visitor can't open. */
export default function NotFound() {
  return (
    <MessageScreen
      title="We can't find that page"
      text="The link may be wrong or switched off, or you may not have access. If someone shared it with you, ask them for a new link."
    >
      <Button asChild size="xl">
        <Link href="/app">Go to your boards</Link>
      </Button>
    </MessageScreen>
  );
}

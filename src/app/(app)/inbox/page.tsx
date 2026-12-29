import type { Metadata } from "next";
import { AppHeader } from "@/components/app/app-header";
import { InboxView } from "@/components/app/inbox-view";

export const metadata: Metadata = { title: "Inbox" };

/** All your notifications on one page. */
export default function InboxPage() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
        <InboxView />
      </main>
    </>
  );
}

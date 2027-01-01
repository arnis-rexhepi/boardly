import type { Metadata } from "next";
import { AppHeader } from "@/components/app/app-header";
import { InboxView } from "@/components/app/inbox-view";

export const metadata: Metadata = { title: "Inbox" };

/** All your notifications on one page. */
export default function InboxPage() {
  return (
    <>
      <AppHeader />
      <InboxView />
    </>
  );
}

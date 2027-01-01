"use client";

import { Button } from "@/components/ui/button";
import { useNotifications } from "@/hooks/use-notifications";
import { Page } from "./page";
import { NotificationList } from "./notification-list";

/** Full-page list of notifications with "mark all as read". */
export function InboxView() {
  const { items, unread, status, markRead } = useNotifications();
  return (
    <Page
      title="Inbox"
      text={unread > 0 ? `${unread} unread` : "Mentions, assignments and due dates from all your workspaces."}
      action={
        unread > 0 ? (
          <Button size="lg" onClick={() => markRead()}>
            Mark all as read
          </Button>
        ) : null
      }
    >
      <div className="max-w-3xl overflow-hidden rounded-2xl bg-card">
        <NotificationList items={items} status={status} onOpen={(n) => !n.readAt && void markRead([n.id])} />
      </div>
    </Page>
  );
}

"use client";

import { Button } from "@/components/ui/button";
import { useNotifications } from "@/hooks/use-notifications";
import { NotificationList } from "./notification-list";

/** Full-page list of notifications with "mark all as read". */
export function InboxView() {
  const { items, unread, status, markRead } = useNotifications();
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Inbox</h1>
          <p className="text-sm text-muted-foreground">
            {unread > 0 ? `${unread} unread` : "Mentions, assignments and due dates across your workspaces."}
          </p>
        </div>
        {unread > 0 ? (
          <Button variant="outline" size="sm" onClick={() => markRead()}>
            Mark all as read
          </Button>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <NotificationList items={items} status={status} onOpen={(n) => !n.readAt && void markRead([n.id])} />
      </div>
    </div>
  );
}

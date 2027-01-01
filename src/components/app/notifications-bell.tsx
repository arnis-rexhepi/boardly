"use client";

import { BellIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNotifications } from "@/hooks/use-notifications";
import { NotificationList } from "./notification-list";

/** Bell with an unread count that opens your latest notifications. */
export function NotificationsBell() {
  const { items, unread, status, refresh, markRead } = useNotifications();
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Something may have arrived since the last timed refresh.
        if (next) void refresh();
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <BellIcon />
          {unread > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-brand-foreground tabular-nums">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] gap-0 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          <div className="flex items-center gap-1">
            {unread > 0 ? (
              <Button variant="ghost" size="xs" onClick={() => markRead()}>
                Mark all read
              </Button>
            ) : null}
            <Button variant="ghost" size="xs" asChild>
              <Link href="/inbox" onClick={() => setOpen(false)}>
                View all
              </Link>
            </Button>
          </div>
        </div>
        <NotificationList
          compact
          items={items.slice(0, 12)}
          status={status}
          onOpen={(n) => {
            setOpen(false);
            if (!n.readAt) void markRead([n.id]);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

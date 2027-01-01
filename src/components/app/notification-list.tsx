"use client";

import { format } from "date-fns";
import { AtSignIcon, BellOffIcon, CalendarClockIcon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { RelativeTime } from "@/components/shared/relative-time";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { mentionsToPlainText } from "@/lib/mentions";
import type { NotificationDto } from "@/lib/types";
import { cn } from "@/lib/utils";

function describe(n: NotificationDto): string {
  const who = n.actor?.name ?? "Someone";
  switch (n.type) {
    case "mention":
      return `${who} mentioned you on`;
    case "assigned":
      return `${who} assigned you to`;
    case "due_soon":
      return n.data.dueAt ? `Due ${format(new Date(n.data.dueAt), "MMM d, h:mm a")}:` : "Due soon:";
  }
}

const ICONS = { mention: AtSignIcon, assigned: UserPlusIcon, due_soon: CalendarClockIcon } as const;

/** A list of notifications; used in the bell popover and on the inbox page. */
export function NotificationList({
  items,
  status,
  onOpen,
  compact = false,
}: {
  items: NotificationDto[];
  status: "loading" | "ready" | "error";
  onOpen: (n: NotificationDto) => void;
  compact?: boolean;
}) {
  if (status === "loading") {
    return (
      <div className="space-y-3 p-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-7 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (status === "error") {
    return <p className="p-6 text-center text-sm text-muted-foreground">Couldn’t load notifications.</p>;
  }
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        <BellOffIcon className="size-5 text-muted-foreground" />
        <p className="text-sm font-medium">You’re all caught up</p>
        <p className="text-xs text-muted-foreground">Mentions, assignments and due dates show up here.</p>
      </div>
    );
  }
  return (
    <ul className={cn("divide-y", compact && "max-h-[420px] overflow-y-auto scrollbar-thin")}>
      {items.map((n) => {
        const Icon = ICONS[n.type];
        return (
          <li key={n.id}>
            <Link
              href={`/b/${n.boardId}?card=${n.cardId}` as `/b/${string}`}
              onClick={() => onOpen(n)}
              className={cn("flex gap-3 px-3 py-3 outline-none transition-colors hover:bg-accent/60 focus-visible:bg-accent", !compact && "px-4 py-4")}
            >
              <div className="relative shrink-0">
                {n.actor ? (
                  <UserAvatar user={n.actor} size="sm" />
                ) : (
                  <span className="flex size-6 items-center justify-center rounded-full bg-muted">
                    <Icon className="size-3.5 text-muted-foreground" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="text-muted-foreground">{describe(n)} </span>
                  <span className="font-medium">{n.data.cardTitle ?? "a card"}</span>
                </p>
                {n.data.excerpt ? (
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{mentionsToPlainText(n.data.excerpt)}</p>
                ) : null}
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon className="size-3" />
                  <span className="truncate">{n.data.boardTitle}</span>
                  <span aria-hidden>·</span>
                  <RelativeTime date={n.createdAt} />
                </p>
              </div>
              {!n.readAt ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" /> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

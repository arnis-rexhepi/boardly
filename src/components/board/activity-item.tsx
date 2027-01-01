import { RelativeTime } from "@/components/shared/relative-time";
import { UserAvatar } from "@/components/shared/user-avatar";
import { describeActivity } from "@/lib/activity-format";
import type { ActivityDto } from "@/lib/types";
import { useFindPerson } from "./board-provider";

/** One line of history: who did what, and when. `children` go next to the time. */
export function ActivityItem({
  entry,
  inCard = false,
  children,
}: {
  entry: ActivityDto;
  /** Leaves out the card's title, for the history inside that card. */
  inCard?: boolean;
  children?: React.ReactNode;
}) {
  const findPerson = useFindPerson();
  const actor = findPerson(entry.actorId);
  return (
    <li className="flex gap-3 text-sm">
      <UserAvatar user={actor} size="sm" />
      <div className="min-w-0 flex-1 leading-snug">
        <span className="font-semibold">{actor.name}</span> {describeActivity(entry, (id) => findPerson(id).name, inCard)}
        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
          <RelativeTime date={entry.createdAt} />
          {children}
        </div>
      </div>
    </li>
  );
}

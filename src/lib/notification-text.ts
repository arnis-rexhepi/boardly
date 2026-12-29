import { formatDistanceStrict } from "date-fns";

/** Subject line of a notification email. */
export function notificationHeading(type: string, actorName: string | null, dueAt?: string, now = new Date()): string {
  const who = actorName ?? "Someone";
  switch (type) {
    case "mention":
      return `${who} mentioned you`;
    case "assigned":
      return `${who} assigned you to a card`;
    case "due_soon":
      return dueAt && new Date(dueAt) > now
        ? `A card is due in ${formatDistanceStrict(new Date(dueAt), now, { roundingMethod: "floor" })}`
        : "A card is due soon";
    default:
      return "Something changed on Boardly";
  }
}

/** The exact due time for emails. We don't know the reader's time zone, so it is always UTC and says so. */
export function dueTimeForEmail(dueAt: string): string {
  return new Date(dueAt).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

/**
 * Whether sending an email again later could work. Being rate limited or having
 * a server or network problem passes; a refused address stays refused.
 */
export function canRetryEmail(statusCode: number | null | undefined): boolean {
  return statusCode == null || statusCode === 429 || statusCode >= 500;
}

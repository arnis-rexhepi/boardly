import { format } from "date-fns";
import type { ActivityDto } from "./types";

type NameOf = (userId: string | null | undefined) => string;

const str = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * Describes one activity entry as a short sentence, without the actor's name
 * (the UI shows the name separately). `inCard` drops the card title when the
 * sentence is shown inside that card already.
 */
export function describeActivity(activity: ActivityDto, nameOf: NameOf, inCard = false): string {
  const d = activity.data;
  const card = inCard ? "this card" : `“${str(d.title) || "a card"}”`;

  switch (activity.type) {
    case "board.created":
      return "created this board";
    case "board.renamed":
      return `renamed the board to “${str(d.to)}”`;
    case "board.shared":
      return "turned on the public link";
    case "board.unshared":
      return "turned off the public link";
    case "list.created":
      return `added the list “${str(d.title)}”`;
    case "list.renamed":
      return `renamed the list “${str(d.from)}” to “${str(d.to)}”`;
    case "list.archived":
      return `archived the list “${str(d.title)}”`;
    case "list.restored":
      return `restored the list “${str(d.title)}”`;
    case "card.created":
      return inCard ? `added this card to ${str(d.listTitle)}` : `added ${card} to ${str(d.listTitle)}`;
    case "card.renamed":
      return `renamed ${inCard ? "this card" : `“${str(d.from)}”`} to “${str(d.to)}”`;
    case "card.moved":
      return `moved ${card} from ${str(d.from)} to ${str(d.to)}`;
    case "card.archived":
      return `archived ${card}`;
    case "card.restored":
      return `restored ${card}`;
    case "card.assigned":
      return `assigned ${nameOf(str(d.userId))} to ${card}`;
    case "card.unassigned":
      return `removed ${nameOf(str(d.userId))} from ${card}`;
    case "card.due_set":
      return `set the due date${inCard ? "" : ` of ${card}`} to ${d.dueAt ? format(new Date(str(d.dueAt)), "MMM d, h:mm a") : "a date"}`;
    case "card.due_removed":
      return `removed the due date${inCard ? "" : ` of ${card}`}`;
    case "card.due_completed":
      return `marked ${card} as done`;
    case "checklist.item_completed":
      return `completed “${str(d.text)}”${inCard ? "" : ` on ${card}`}`;
    case "comment.created":
      return `commented${inCard ? "" : ` on ${card}`}`;
    case "attachment.added":
      return `attached ${str(d.name)}${inCard ? "" : ` to ${card}`}`;
    case "attachment.removed":
      return `removed the attachment ${str(d.name)}`;
    default:
      return "made a change";
  }
}

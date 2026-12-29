import type { CardSummary } from "./types";

export type DueFilter = "overdue" | "soon" | "none" | "done";

export type CardFilters = {
  text: string;
  labelIds: string[];
  /** User ids; the special value "none" matches cards nobody is assigned to. */
  memberIds: string[];
  due: DueFilter[];
};

export const EMPTY_FILTERS: CardFilters = { text: "", labelIds: [], memberIds: [], due: [] };

export const UNASSIGNED = "none";

const DAY_MS = 24 * 60 * 60 * 1000;

export function activeFilterCount(filters: CardFilters): number {
  return (filters.text.trim() ? 1 : 0) + filters.labelIds.length + filters.memberIds.length + filters.due.length;
}

function matchesDue(card: CardSummary, due: DueFilter, now: number): boolean {
  const at = card.dueAt ? new Date(card.dueAt).getTime() : null;
  switch (due) {
    case "none":
      return at === null;
    case "done":
      return at !== null && card.dueCompleted;
    case "overdue":
      return at !== null && !card.dueCompleted && at < now;
    case "soon":
      return at !== null && !card.dueCompleted && at >= now && at <= now + 7 * DAY_MS;
  }
}

/**
 * True when a card passes every active filter group. Inside a group any match
 * is enough (label A or label B); across groups all must match (a label AND a member).
 */
export function matchesFilters(card: CardSummary, filters: CardFilters, now = Date.now()): boolean {
  const text = filters.text.trim().toLowerCase();
  if (text && !card.title.toLowerCase().includes(text)) return false;
  if (filters.labelIds.length > 0 && !filters.labelIds.some((id) => card.labelIds.includes(id))) return false;
  if (
    filters.memberIds.length > 0 &&
    !filters.memberIds.some((id) => (id === UNASSIGNED ? card.assigneeIds.length === 0 : card.assigneeIds.includes(id)))
  ) {
    return false;
  }
  if (filters.due.length > 0 && !filters.due.some((due) => matchesDue(card, due, now))) return false;
  return true;
}

/**
 * Drops filters for labels or people that are gone. Their checkboxes are gone
 * too, so a leftover filter would hide every card with no clear way to undo it.
 */
export function pruneFilters(filters: CardFilters, labelIds: string[], memberIds: string[]): CardFilters {
  const labels = filters.labelIds.filter((id) => labelIds.includes(id));
  const members = filters.memberIds.filter((id) => id === UNASSIGNED || memberIds.includes(id));
  if (labels.length === filters.labelIds.length && members.length === filters.memberIds.length) return filters;
  return { ...filters, labelIds: labels, memberIds: members };
}

/** Due-date state used to color the due badge on a card. */
export function dueStatus(card: Pick<CardSummary, "dueAt" | "dueCompleted">, now = Date.now()) {
  if (!card.dueAt) return null;
  if (card.dueCompleted) return "done" as const;
  const at = new Date(card.dueAt).getTime();
  if (at < now) return "overdue" as const;
  if (at - now < DAY_MS) return "soon" as const;
  return "later" as const;
}

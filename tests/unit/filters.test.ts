import { describe, expect, it } from "vitest";
import { activeFilterCount, dueStatus, EMPTY_FILTERS, matchesFilters, pruneFilters, UNASSIGNED } from "@/lib/filters";
import { card } from "./fixtures";

const now = new Date("2026-03-01T12:00:00Z").getTime();
const hours = (h: number) => new Date(now + h * 3_600_000).toISOString();

describe("filters", () => {
  const labelled = card({ id: "c1", listId: "l1", position: "a0", title: "Fix login", labelIds: ["red"], assigneeIds: ["ana"] });
  const plain = card({ id: "c2", listId: "l1", position: "a1", title: "Write docs" });

  it("shows everything with no filters", () => {
    expect(matchesFilters(plain, EMPTY_FILTERS, now)).toBe(true);
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
  });

  it("matches any label within the label group", () => {
    const filters = { ...EMPTY_FILTERS, labelIds: ["red", "blue"] };
    expect(matchesFilters(labelled, filters, now)).toBe(true);
    expect(matchesFilters(plain, filters, now)).toBe(false);
  });

  it("requires every active group to match", () => {
    const filters = { ...EMPTY_FILTERS, labelIds: ["red"], memberIds: ["bo"] };
    expect(matchesFilters(labelled, filters, now)).toBe(false);
  });

  it("can find unassigned cards", () => {
    const filters = { ...EMPTY_FILTERS, memberIds: [UNASSIGNED] };
    expect(matchesFilters(plain, filters, now)).toBe(true);
    expect(matchesFilters(labelled, filters, now)).toBe(false);
  });

  it("matches keywords without caring about case", () => {
    expect(matchesFilters(labelled, { ...EMPTY_FILTERS, text: "LOGIN" }, now)).toBe(true);
  });

  it("filters by due date", () => {
    const overdue = card({ id: "c3", listId: "l1", position: "a2", dueAt: hours(-2) });
    const done = card({ id: "c4", listId: "l1", position: "a3", dueAt: hours(-2), dueCompleted: true });
    const filters = { ...EMPTY_FILTERS, due: ["overdue" as const] };
    expect(matchesFilters(overdue, filters, now)).toBe(true);
    expect(matchesFilters(done, filters, now)).toBe(false);
    expect(matchesFilters(done, { ...EMPTY_FILTERS, due: ["done"] }, now)).toBe(true);
    expect(matchesFilters(plain, { ...EMPTY_FILTERS, due: ["none"] }, now)).toBe(true);
  });

  it("forgets filters for deleted labels and people who left", () => {
    const filters = { ...EMPTY_FILTERS, labelIds: ["red", "gone"], memberIds: [UNASSIGNED, "ana", "left"] };
    expect(pruneFilters(filters, ["red"], ["ana"])).toEqual({ ...filters, labelIds: ["red"], memberIds: [UNASSIGNED, "ana"] });
  });

  it("keeps the same filters object when nothing is gone", () => {
    const filters = { ...EMPTY_FILTERS, labelIds: ["red"] };
    expect(pruneFilters(filters, ["red"], [])).toBe(filters);
  });

  it("colors due dates by how close they are", () => {
    expect(dueStatus({ dueAt: hours(-1), dueCompleted: false }, now)).toBe("overdue");
    expect(dueStatus({ dueAt: hours(5), dueCompleted: false }, now)).toBe("soon");
    expect(dueStatus({ dueAt: hours(72), dueCompleted: false }, now)).toBe("later");
    expect(dueStatus({ dueAt: hours(-1), dueCompleted: true }, now)).toBe("done");
    expect(dueStatus({ dueAt: null, dueCompleted: false }, now)).toBeNull();
  });
});

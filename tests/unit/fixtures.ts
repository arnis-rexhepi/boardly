import type { BoardSnapshot, CardSummary, ListDto } from "@/lib/types";

/** Builders for small, readable test boards. */
export const NOW = "2026-03-01T12:00:00.000Z";

export function card(overrides: Partial<CardSummary> & Pick<CardSummary, "id" | "listId" | "position">): CardSummary {
  return {
    boardId: "board00000000001",
    title: `Card ${overrides.id}`,
    dueAt: null,
    dueCompleted: false,
    coverColor: null,
    coverImageUrl: null,
    labelIds: [],
    assigneeIds: [],
    checklistDone: 0,
    checklistTotal: 0,
    commentCount: 0,
    attachmentCount: 0,
    hasDescription: false,
    updatedAt: NOW,
    ...overrides,
  };
}

export function list(overrides: Partial<ListDto> & Pick<ListDto, "id" | "position">): ListDto {
  return { boardId: "board00000000001", title: `List ${overrides.id}`, updatedAt: NOW, ...overrides };
}

export function snapshot(lists: ListDto[], cards: CardSummary[]): BoardSnapshot {
  return {
    board: {
      id: "board00000000001",
      workspaceId: "org_test",
      title: "Test board",
      background: "slate",
      shareToken: null,
      createdById: "user_a",
      updatedAt: NOW,
    },
    workspace: { id: "org_test", slug: "test", name: "Test", imageUrl: null },
    lists,
    cards,
    labels: [],
    members: [],
    me: { id: "user_a", role: "member" },
  };
}

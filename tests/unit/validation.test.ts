import { describe, expect, it } from "vitest";
import { createCardInput, inviteMembersInput, moveCardInput, toggleReactionInput, updateCardInput } from "@/lib/validation";

const id = "abcdefghij123456";

describe("validation", () => {
  it("trims titles and rejects empty ones", () => {
    expect(createCardInput.parse({ id, listId: id, title: "  Write tests  " }).title).toBe("Write tests");
    expect(createCardInput.safeParse({ id, listId: id, title: "   " }).success).toBe(false);
  });

  it("rejects ids that don't look like ours", () => {
    expect(moveCardInput.safeParse({ cardId: "../../etc", toListId: id, afterCardId: null }).success).toBe(false);
  });

  it("only accepts known colors and emojis", () => {
    expect(updateCardInput.safeParse({ cardId: id, coverColor: "hotpink" }).success).toBe(false);
    expect(toggleReactionInput.safeParse({ commentId: id, emoji: "💩", on: true }).success).toBe(false);
    expect(toggleReactionInput.safeParse({ commentId: id, emoji: "🎉", on: true }).success).toBe(true);
  });

  it("requires a full date-time with a time zone for due dates", () => {
    expect(updateCardInput.safeParse({ cardId: id, dueAt: "2026-05-01" }).success).toBe(false);
    expect(updateCardInput.safeParse({ cardId: id, dueAt: "2026-05-01T17:00:00.000Z" }).success).toBe(true);
  });

  it("validates invite emails", () => {
    const bad = inviteMembersInput.safeParse({ workspaceId: "org_1", emails: ["not-an-email"], role: "member" });
    expect(bad.success).toBe(false);
  });
});

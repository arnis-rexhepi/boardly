import { describe, expect, it } from "vitest";
import { canRetryEmail, dueTimeForEmail, notificationHeading } from "@/lib/notification-text";

const now = new Date("2026-03-01T12:00:00Z");

describe("notification emails", () => {
  it("says who did what", () => {
    expect(notificationHeading("assigned", "Ana")).toBe("Ana assigned you to a card");
    expect(notificationHeading("mention", null)).toBe("Someone mentioned you");
  });

  it("says how long is left before a due date", () => {
    expect(notificationHeading("due_soon", null, "2026-03-01T17:20:00Z", now)).toBe("A card is due in 5 hours");
    expect(notificationHeading("due_soon", null, "2026-03-01T11:00:00Z", now)).toBe("A card is due soon");
  });

  it("always names the time zone of a due time", () => {
    expect(dueTimeForEmail("2026-03-01T17:20:00Z")).toBe("Sun, Mar 1, 5:20 PM UTC");
  });

  it("retries busy or broken servers, not refused addresses", () => {
    expect([429, 500, null].map(canRetryEmail)).toEqual([true, true, true]);
    expect([403, 422].map(canRetryEmail)).toEqual([false, false]);
  });
});

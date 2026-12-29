import { describe, expect, it } from "vitest";
import { can, resolveRole, type Action } from "@/lib/permissions";

describe("permissions", () => {
  it("lets guests look but never change anything", () => {
    expect(can("guest", "board:view")).toBe(true);
    const changes: Action[] = ["board:edit", "board:create", "board:delete", "board:share", "comment:create", "workspace:invite"];
    for (const action of changes) expect(can("guest", action)).toBe(false);
  });

  it("lets members work on boards but not manage the workspace", () => {
    expect(can("member", "board:edit")).toBe(true);
    expect(can("member", "comment:create")).toBe(true);
    expect(can("member", "workspace:invite")).toBe(false);
    expect(can("member", "board:delete")).toBe(false);
  });

  it("lets admins do everything", () => {
    expect(can("admin", "workspace:manage")).toBe(true);
    expect(can("admin", "board:delete")).toBe(true);
  });

  it("denies everything without a role", () => {
    expect(can(null, "board:view")).toBe(false);
    expect(can(undefined, "board:view")).toBe(false);
  });
});

describe("resolveRole", () => {
  it("trusts Clerk for admins", () => {
    expect(resolveRole("org:admin", "guest", undefined)).toBe("admin");
  });

  it("keeps a guest a guest when Clerk only says member", () => {
    expect(resolveRole("org:member", "guest", undefined)).toBe("guest");
  });

  it("uses the invited role for someone new", () => {
    expect(resolveRole("org:member", undefined, "guest")).toBe("guest");
  });

  it("turns a former admin into a member when Clerk demotes them", () => {
    expect(resolveRole("org:member", "admin", undefined)).toBe("member");
  });
});

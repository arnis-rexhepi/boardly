import { describe, expect, it, vi } from "vitest";
import { addMentions, parseMentions } from "@/lib/mentions";
import { actingUserId, runAsUser } from "@/server/acting-user";
import { readTools } from "@/server/agent/read-tools";
import { writeTools } from "@/server/agent/write-tools";

// Lets the server code load without a server, keys or a database. These tests never reach any of them.
vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000", DATABASE_URL: "postgres://localhost/unused" },
  services: {},
}));

const jane = { id: "user_jane", name: "Jane Smith" };
const shortJane = { id: "user_short", name: "Jane" };

describe("acting for a person", () => {
  it("never mixes up people whose agents ask at the same moment", async () => {
    const people = Array.from({ length: 20 }, (_, i) => `user_${i}`);
    const seen = await Promise.all(
      people.map((person, i) =>
        runAsUser(person, async () => {
          await new Promise((resolve) => setTimeout(resolve, 20 - i));
          return actingUserId();
        }),
      ),
    );
    expect(seen).toEqual(people);
  });

  it("is over as soon as the request is", async () => {
    await runAsUser(jane.id, async () => undefined);
    expect(actingUserId()).toBeUndefined();
  });
});

describe("mentions in plain-text comments", () => {
  it("turns @Name into a mention where it stands", () => {
    expect(addMentions("Can you look, @Jane Smith?", [jane])).toBe("Can you look, @[Jane Smith](user_jane)?");
  });

  it("puts people the text doesn't name at the start", () => {
    expect(addMentions("Found a bug.", [jane])).toBe("@[Jane Smith](user_jane) Found a bug.");
  });

  it("keeps a short name apart from a longer one that starts the same", () => {
    const body = addMentions("@Jane and @Jane Smith", [shortJane, jane]);
    expect(body).toBe("@[Jane](user_short) and @[Jane Smith](user_jane)");
    expect(parseMentions(body)).toEqual(["user_short", "user_jane"]);
  });
});

describe("what an agent can do", () => {
  const tools = [...readTools, ...writeTools];

  it("has no way to delete, archive, manage people or share", () => {
    const risky = /delete|archive|restore|invite|role|share|link|description|whiteboard/;
    expect(tools.map((tool) => tool.name).filter((name) => risky.test(name))).toEqual([]);
  });

  it("marks exactly the tools that change nothing as read-only", () => {
    expect(readTools.every((tool) => tool.kind === "read")).toBe(true);
    expect(writeTools.every((tool) => tool.kind === "write")).toBe(true);
  });

  it("refuses fields it doesn't know instead of ignoring them", async () => {
    for (const tool of tools) expect(await tool.run({ surprise: true })).toMatchObject({ ok: false, code: "INVALID" });
  });
});

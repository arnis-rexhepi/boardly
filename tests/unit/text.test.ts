import { describe, expect, it } from "vitest";
import { mentionToken, mentionsToPlainText, parseMentions, splitMentions } from "@/lib/mentions";
import { proseMirrorToText } from "@/lib/prosemirror-text";
import { toPrefixTsQuery } from "@/lib/search";

describe("mentions", () => {
  it("finds each mentioned user once, in order", () => {
    const body = `Hi ${mentionToken("Ana Ruiz", "user_1")} and ${mentionToken("Bo", "user_2")}, ${mentionToken("Ana Ruiz", "user_1")} again`;
    expect(parseMentions(body)).toEqual(["user_1", "user_2"]);
  });

  it("keeps the token parseable even when the name has brackets", () => {
    const token = mentionToken("Sam [ops] (lead)", "user_3");
    expect(parseMentions(token)).toEqual(["user_3"]);
  });

  it("splits a body into text and mention pieces", () => {
    const parts = splitMentions(`Ping ${mentionToken("Bo", "user_2")}!`);
    expect(parts).toEqual([
      { kind: "text", text: "Ping " },
      { kind: "mention", name: "Bo", userId: "user_2" },
      { kind: "text", text: "!" },
    ]);
  });

  it("reads naturally as plain text", () => {
    expect(mentionsToPlainText(`Thanks ${mentionToken("Bo", "user_2")}`)).toBe("Thanks @Bo");
  });
});

describe("search query", () => {
  it("matches word prefixes and drops punctuation", () => {
    expect(toPrefixTsQuery("desi rev!")).toBe("desi:* & rev:*");
  });

  it("can't be used to inject tsquery operators", () => {
    expect(toPrefixTsQuery("a & b | !c <-> d:*")).toBe("a:* & b:* & c:* & d:*");
  });

  it("returns null for nothing searchable", () => {
    expect(toPrefixTsQuery("  !!  ")).toBeNull();
  });
});

describe("proseMirrorToText", () => {
  it("puts each block on its own line", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "heading", content: [{ type: "text", text: "Plan" }] },
        { type: "paragraph", content: [{ type: "text", text: "Ship " }, { type: "text", text: "Friday" }] },
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "QA" }] }] }],
        },
      ],
    };
    expect(proseMirrorToText(doc)).toBe("Plan\nShip Friday\nQA");
  });

  it("handles an empty document", () => {
    expect(proseMirrorToText({ type: "doc", content: [{ type: "paragraph" }] })).toBe("");
    expect(proseMirrorToText(null)).toBe("");
  });
});

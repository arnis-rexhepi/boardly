import { describe, expect, it } from "vitest";
import { cardKeyboardTarget } from "@/components/board/drag-columns";

const columns = { todo: ["a", "b", "c"], doing: [], done: ["d"] };
const order = ["todo", "doing", "done"];
const target = (card: string, key: string, over: string | null = null) =>
  cardKeyboardTarget(columns, order, card, over, key);

describe("moving a card with the arrow keys", () => {
  it("goes to the next card up or down", () => {
    expect(target("b", "ArrowUp")).toBe("a");
    expect(target("b", "ArrowDown")).toBe("c");
  });

  it("counts from the card it hovers over, so repeated presses keep moving", () => {
    expect(target("a", "ArrowDown", "b")).toBe("c");
  });

  it("can reach an empty list", () => {
    expect(target("a", "ArrowRight")).toBe("list-body:doing");
    expect(target("d", "ArrowLeft")).toBe("list-body:doing");
  });

  it("aims at the last card when the next list is shorter", () => {
    const [first, last] = [["a", "b", "c"], ["d", "e"]];
    expect(cardKeyboardTarget({ first, last }, ["first", "last"], "c", null, "ArrowRight")).toBe("e");
  });

  it("stays put at the edges of the board", () => {
    expect(target("a", "ArrowUp")).toBeNull();
    expect(target("c", "ArrowDown")).toBeNull();
    expect(target("a", "ArrowLeft")).toBeNull();
    expect(target("d", "ArrowRight")).toBeNull();
  });
});

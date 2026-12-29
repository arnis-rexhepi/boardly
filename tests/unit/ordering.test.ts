import { describe, expect, it } from "vitest";
import { compareKeys, initialPositions, neighbourAbove, positionAfter, positionAtEnd, sortByPosition } from "@/lib/ordering";

const items = (keys: string[]) => keys.map((position, i) => ({ id: `i${i}`, position }));

describe("ordering", () => {
  it("compares keys by byte order, like Postgres COLLATE \"C\"", () => {
    // Uppercase sorts before lowercase in byte order, unlike a locale-aware sort.
    expect(compareKeys("Z", "a")).toBeLessThan(0);
    expect(sortByPosition(items(["b", "a0", "A"])).map((i) => i.position)).toEqual(["A", "a0", "b"]);
  });

  it("creates evenly ordered starting keys", () => {
    const keys = initialPositions(5);
    expect(keys).toHaveLength(5);
    expect([...keys].sort(compareKeys)).toEqual(keys);
  });

  it("places an item first, between two items, and last", () => {
    const siblings = items(initialPositions(3));
    const first = positionAfter(siblings, null);
    const middle = positionAfter(siblings, "i0");
    const last = positionAfter(siblings, "i2");

    expect(compareKeys(first, siblings[0].position)).toBeLessThan(0);
    expect(compareKeys(middle, siblings[0].position)).toBeGreaterThan(0);
    expect(compareKeys(middle, siblings[1].position)).toBeLessThan(0);
    expect(compareKeys(last, siblings[2].position)).toBeGreaterThan(0);
  });

  it("ignores the moving item itself when working out its new place", () => {
    const siblings = items(initialPositions(3));
    // Moving i0 to just after i1 must land between i1 and i2.
    const key = positionAfter(siblings, "i1", "i0");
    expect(compareKeys(key, siblings[1].position)).toBeGreaterThan(0);
    expect(compareKeys(key, siblings[2].position)).toBeLessThan(0);
  });

  it("falls back to the end when the item to follow is gone", () => {
    const siblings = items(initialPositions(2));
    expect(positionAfter(siblings, "missing")).toBe(positionAtEnd(siblings));
  });

  it("never needs to renumber, even after many inserts in the same spot", () => {
    let siblings = items(initialPositions(2));
    for (let i = 0; i < 200; i++) {
      const key = positionAfter(siblings, "i0");
      siblings = sortByPosition([...siblings, { id: `n${i}`, position: key }]);
    }
    const keys = siblings.map((s) => s.position);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("finds the neighbour above after a drop", () => {
    expect(neighbourAbove(["a", "b", "c"], "c")).toBe("b");
    expect(neighbourAbove(["a", "b", "c"], "a")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { cameraToFit, zoomAround } from "@/components/whiteboard/camera";

const note = (x: number, y: number) => ({ x, y, width: 200, height: 100 });
const view = { width: 1000, height: 600 };

describe("whiteboard camera", () => {
  it("keeps the spot under the pointer still while zooming", () => {
    const camera = { x: 40, y: -20, zoom: 1 };
    const pointer = { x: 300, y: 200 };
    const before = (pointer.x - camera.x) / camera.zoom;
    const next = zoomAround(camera, pointer, 1.5);
    expect(next.zoom).toBe(1.5);
    expect((pointer.x - next.x) / next.zoom).toBeCloseTo(before);
  });

  it("stops zooming at its limits without drifting away", () => {
    const camera = { x: 10, y: 10, zoom: 2 };
    expect(zoomAround(camera, { x: 500, y: 300 }, 3)).toEqual(camera);
  });

  it("centers the notes and never zooms in past 100%", () => {
    expect(cameraToFit([note(0, 0)], view)).toEqual({ zoom: 1, x: 400, y: 250 });
  });

  it("zooms out until notes that are far apart fit", () => {
    const camera = cameraToFit([note(0, 0), note(2000, 0)], view);
    expect(camera.zoom).toBeLessThan(1);
    expect(camera.x).toBeGreaterThanOrEqual(0);
    expect(2200 * camera.zoom + camera.x).toBeLessThanOrEqual(view.width);
  });
});

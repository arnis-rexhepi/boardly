import type { Note } from "@/liveblocks.config";

/** Which part of the endless whiteboard is on screen: how far it is moved, and how far zoomed. */
export type Camera = { x: number; y: number; zoom: number };

type Point = { x: number; y: number };
type Size = { width: number; height: number };

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
/** Empty space kept around the notes when they are all brought into view. */
const PADDING = 64;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Zooms in or out while the spot under `point` (in screen pixels) stays where it is. */
export function zoomAround(camera: Camera, point: Point, factor: number): Camera {
  const zoom = clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const scale = zoom / camera.zoom;
  return { zoom, x: point.x - (point.x - camera.x) * scale, y: point.y - (point.y - camera.y) * scale };
}

/** The camera that shows every note, never zoomed in past 100%. */
export function cameraToFit(notes: readonly Pick<Note, "x" | "y" | "width" | "height">[], view: Size): Camera {
  if (notes.length === 0) return { x: 0, y: 0, zoom: 1 };
  const left = Math.min(...notes.map((n) => n.x));
  const top = Math.min(...notes.map((n) => n.y));
  const width = Math.max(...notes.map((n) => n.x + n.width)) - left;
  const height = Math.max(...notes.map((n) => n.y + n.height)) - top;
  const zoom = clamp(Math.min((view.width - PADDING * 2) / width, (view.height - PADDING * 2) / height), MIN_ZOOM, 1);
  return {
    zoom,
    x: (view.width - width * zoom) / 2 - left * zoom,
    y: (view.height - height * zoom) / 2 - top * zoom,
  };
}

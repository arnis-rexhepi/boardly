"use client";

import { LiveObject } from "@liveblocks/client";
import {
  ClientSideSuspense,
  shallow,
  useCanRedo,
  useCanUndo,
  useHistory,
  useMutation,
  useOthersMapped,
  useRedo,
  useUndo,
} from "@liveblocks/react";
import { useStorage } from "@liveblocks/react/suspense";
import { MinusIcon, PlusIcon, Redo2Icon, ScanIcon, StickyNoteIcon, Undo2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LIMITS, NOTE_COLORS, type NoteColor } from "@/lib/constants";
import { createId } from "@/lib/ids";
import { cn } from "@/lib/utils";
import { shallowEqual, useBoard, useBoardContext, useCan } from "@/components/board/board-provider";
import { orderedLists } from "@/components/board/board-state";
import { usePresence } from "@/components/board/realtime";
import type { Note } from "@/liveblocks.config";
import { StickyNote } from "./sticky-note";

const NOTE_SIZE = { width: 208, height: 168 };
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;

type Camera = { x: number; y: number; zoom: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The board's shared whiteboard. Needs real-time, because the notes live in Liveblocks storage. */
export function Whiteboard() {
  const { enabled } = usePresence();
  if (!enabled) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Empty className="max-w-md rounded-xl border bg-background/80 backdrop-blur">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <StickyNoteIcon />
            </EmptyMedia>
            <EmptyTitle>The whiteboard needs real-time</EmptyTitle>
            <EmptyDescription>
              Sticky notes are shared live through Liveblocks, which isn&apos;t set up on this server yet. The board view
              works without it.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }
  return (
    <ClientSideSuspense fallback={<WhiteboardSkeleton />}>
      <WhiteboardCanvas />
    </ClientSideSuspense>
  );
}

function WhiteboardSkeleton() {
  return (
    <div className="relative flex-1" aria-busy="true" aria-label="Loading whiteboard">
      <Skeleton className="absolute top-16 left-24 h-40 w-52 opacity-60" />
      <Skeleton className="absolute top-40 left-96 h-40 w-52 opacity-60" />
      <Skeleton className="absolute top-24 left-[42rem] h-40 w-52 opacity-60" />
    </div>
  );
}

/** The camera that shows every note, never zoomed in past 100%. */
function cameraToFit(notes: readonly Pick<Note, "x" | "y" | "width" | "height">[], view: { width: number; height: number }): Camera {
  if (notes.length === 0) return { x: 0, y: 0, zoom: 1 };
  const minX = Math.min(...notes.map((n) => n.x));
  const minY = Math.min(...notes.map((n) => n.y));
  const maxX = Math.max(...notes.map((n) => n.x + n.width));
  const maxY = Math.max(...notes.map((n) => n.y + n.height));
  const padding = 64;
  const zoom = clamp(
    Math.min((view.width - padding * 2) / (maxX - minX), (view.height - padding * 2) / (maxY - minY)),
    MIN_ZOOM,
    1,
  );
  return {
    zoom,
    x: (view.width - (maxX - minX) * zoom) / 2 - minX * zoom,
    y: (view.height - (maxY - minY) * zoom) / 2 - minY * zoom,
  };
}

function WhiteboardCanvas() {
  const { setPresence } = usePresence();
  const canEdit = useCan("board:edit");
  // Read as a plain object keyed by note id; it changes identity whenever any note changes.
  const notes = useStorage((root) => root.notes);
  const noteList = Object.values(notes);
  const history = useHistory();
  const undo = useUndo();
  const redo = useRedo();
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [color, setColor] = useState<NoteColor>("yellow");
  const [convertId, setConvertId] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; y: number; cameraX: number; cameraY: number } | null>(null);
  const [panning, setPanning] = useState(false);

  const selectedByOthers = useOthersMapped((o) => ({ note: o.presence.selectedNoteId, color: o.info.color }), shallow);

  const toCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = viewport.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return { x: (clientX - rect.left - camera.x) / camera.zoom, y: (clientY - rect.top - camera.y) / camera.zoom };
    },
    [camera],
  );

  const topZ = () => Math.max(0, ...noteList.map((n) => n.z));

  // ---------- Shared changes ----------

  const addNote = useMutation(
    ({ storage, self }, at: { x: number; y: number }, noteColor: NoteColor, z: number) => {
      const id = createId();
      storage.get("notes").set(
        id,
        new LiveObject({
          x: Math.round(at.x - NOTE_SIZE.width / 2),
          y: Math.round(at.y - NOTE_SIZE.height / 2),
          ...NOTE_SIZE,
          text: "",
          color: noteColor,
          authorId: self.id,
          z,
        }),
      );
      return id;
    },
    [],
  );

  const moveNote = useMutation(({ storage }, id: string, x: number, y: number) => {
    storage.get("notes").get(id)?.update({ x, y });
  }, []);

  const raiseNote = useMutation(({ storage }, id: string, z: number) => {
    storage.get("notes").get(id)?.set("z", z);
  }, []);

  const setText = useMutation(({ storage }, id: string, text: string) => {
    storage.get("notes").get(id)?.set("text", text);
  }, []);

  const setNoteColor = useMutation(({ storage }, id: string, noteColor: NoteColor) => {
    storage.get("notes").get(id)?.set("color", noteColor);
  }, []);

  const deleteNote = useMutation(({ storage }, id: string) => {
    storage.get("notes").delete(id);
  }, []);

  // ---------- Selection ----------

  const select = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      setPresence({ selectedNoteId: id });
    },
    [setPresence],
  );

  const handleDelete = useCallback(
    (id: string) => {
      deleteNote(id);
      if (selectedId === id) select(null);
    },
    [deleteNote, select, selectedId],
  );

  // A drag is one undo step, not one per mouse move.
  const handleMoveStart = useCallback(
    (id: string) => {
      history.pause();
      raiseNote(id, Math.max(0, ...noteList.map((n) => n.z)) + 1);
    },
    [history, raiseNote, noteList],
  );
  const handleMoveEnd = useCallback(() => history.resume(), [history]);

  // ---------- Camera: pan with drag or wheel, zoom with ctrl/⌘ + wheel ----------

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setCamera((cam) => {
        if (event.ctrlKey || event.metaKey) {
          const rect = el.getBoundingClientRect();
          const zoom = clamp(cam.zoom * Math.exp(-event.deltaY * 0.0015), MIN_ZOOM, MAX_ZOOM);
          // Keep the point under the pointer still while zooming.
          const px = event.clientX - rect.left;
          const py = event.clientY - rect.top;
          return { zoom, x: px - ((px - cam.x) * zoom) / cam.zoom, y: py - ((py - cam.y) * zoom) / cam.zoom };
        }
        return { ...cam, x: cam.x - event.deltaX, y: cam.y - event.deltaY };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    const rect = viewport.current?.getBoundingClientRect();
    if (!rect) return;
    setCamera((cam) => {
      const zoom = clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      return { zoom, x: cx - ((cx - cam.x) * zoom) / cam.zoom, y: cy - ((cy - cam.y) * zoom) / cam.zoom };
    });
  };

  /** Fits every note on screen, or resets when there are none. */
  const fitToNotes = () => {
    const rect = viewport.current?.getBoundingClientRect();
    if (rect) setCamera(cameraToFit(noteList, rect));
  };

  // Open with every note in view, since people have screens of different sizes.
  const fitOnOpen = useEffectEvent((size: { width: number; height: number }) => setCamera(cameraToFit(noteList, size)));
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      observer.disconnect();
      fitOnOpen(entry.contentRect);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const addAt = (point: { x: number; y: number }) => {
    const id = addNote(point, color, topZ() + 1);
    setAddedId(id);
    select(id);
  };

  const addAtCenter = () => {
    const rect = viewport.current?.getBoundingClientRect();
    if (!rect) return;
    // Nudge each new note a little so several clicks don't stack them exactly.
    const jitter = (noteList.length % 5) * 24;
    addAt(toCanvas(rect.left + rect.width / 2 + jitter, rect.top + rect.height / 2 + jitter));
  };

  // ---------- Keyboard ----------

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId && canEdit) {
        event.preventDefault();
        handleDelete(selectedId);
      } else if (event.key === "Escape") {
        select(null);
      } else if (event.key === "n" && !mod && canEdit) {
        event.preventDefault();
        addAtCenter();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const sorted = Object.entries(notes).sort(([, a], [, b]) => a.z - b.z);
  const othersByNote = new Map<string, string[]>();
  for (const [, other] of selectedByOthers) {
    if (other.note) othersByNote.set(other.note, [...(othersByNote.get(other.note) ?? []), other.color]);
  }

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <div
        ref={viewport}
        className={cn("absolute inset-0 touch-none", panning ? "cursor-grabbing" : "cursor-default")}
        style={{
          // A dot grid that moves and scales with the camera, so panning feels physical.
          backgroundImage: "radial-gradient(color-mix(in oklch, var(--foreground) 16%, transparent) 1px, transparent 1px)",
          backgroundSize: `${24 * camera.zoom}px ${24 * camera.zoom}px`,
          backgroundPosition: `${camera.x}px ${camera.y}px`,
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 && event.button !== 1) return;
          select(null);
          (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
          pan.current = { x: event.clientX, y: event.clientY, cameraX: camera.x, cameraY: camera.y };
          setPanning(true);
        }}
        onPointerMove={(event) => {
          if (event.pointerType !== "touch") setPresence({ cursor: toCanvas(event.clientX, event.clientY) });
          const p = pan.current;
          if (p) setCamera((cam) => ({ ...cam, x: p.cameraX + event.clientX - p.x, y: p.cameraY + event.clientY - p.y }));
        }}
        onPointerUp={() => {
          pan.current = null;
          setPanning(false);
        }}
        onPointerLeave={() => setPresence({ cursor: null })}
        onDoubleClick={(event) => {
          if (!canEdit) return;
          addAt(toCanvas(event.clientX, event.clientY));
        }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }}
        >
          {sorted.map(([id, note]) => (
            <StickyNote
              key={id}
              id={id}
              note={note}
              editable={canEdit}
              selected={selectedId === id}
              startEditing={addedId === id}
              selectedBy={othersByNote.get(id) ?? []}
              zoom={camera.zoom}
              onSelect={select}
              onMoveStart={handleMoveStart}
              onMove={moveNote}
              onMoveEnd={handleMoveEnd}
              onTextChange={setText}
              onColorChange={setNoteColor}
              onDelete={handleDelete}
              onTurnIntoCard={setConvertId}
            />
          ))}
          <CanvasCursors zoom={camera.zoom} />
        </div>
      </div>

      {noteList.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-sm text-center">
            <StickyNoteIcon className="mx-auto mb-3 size-8 text-foreground/40" />
            <p className="font-semibold">A blank canvas</p>
            <p className="mt-1 text-sm text-foreground/60">
              {canEdit
                ? "Double-click anywhere to add a sticky note, or press N. Everyone here sees changes as they happen."
                : "Nobody has added notes yet."}
            </p>
          </div>
        </div>
      ) : null}

      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl border bg-background/95 p-1 shadow-lift backdrop-blur">
        {canEdit ? (
          <>
            <Button size="sm" onClick={addAtCenter}>
              <PlusIcon /> Note
            </Button>
            <div className="flex items-center gap-1 px-1.5" role="radiogroup" aria-label="New note color">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  data-note={c}
                  onClick={() => setColor(c)}
                  className={cn("size-5 rounded-full bg-(--note) ring-1 ring-black/10", color === c && "ring-2 ring-foreground ring-offset-1 ring-offset-background")}
                />
              ))}
            </div>
            <span className="mx-0.5 h-5 w-px bg-border" />
            <ToolButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}>
              <Undo2Icon />
            </ToolButton>
            <ToolButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}>
              <Redo2Icon />
            </ToolButton>
            <span className="mx-0.5 h-5 w-px bg-border" />
          </>
        ) : null}
        <ToolButton label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
          <MinusIcon />
        </ToolButton>
        <button
          type="button"
          onClick={() => setCamera((cam) => ({ ...cam, zoom: 1 }))}
          className="w-12 rounded-md py-1 text-center text-xs font-medium tabular-nums hover:bg-muted"
          aria-label="Reset zoom"
        >
          {Math.round(camera.zoom * 100)}%
        </button>
        <ToolButton label="Zoom in" onClick={() => zoomBy(1.2)}>
          <PlusIcon />
        </ToolButton>
        <ToolButton label="Fit all notes" onClick={fitToNotes}>
          <ScanIcon />
        </ToolButton>
      </div>

      <TurnIntoCardDialog
        noteText={convertId ? (notes[convertId]?.text ?? "") : ""}
        open={convertId !== null}
        onOpenChange={(open) => !open && setConvertId(null)}
      />
    </div>
  );
}

function ToolButton({
  label,
  children,
  ...props
}: { label: string; children: React.ReactNode } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Other people's cursors, drawn in canvas units so they line up with the notes. */
function CanvasCursors({ zoom }: { zoom: number }) {
  const others = useOthersMapped((o) => ({ cursor: o.presence.cursor, color: o.info.color, name: o.info.name }), shallow);
  return (
    <>
      {others.map(([connectionId, { cursor, color, name }]) =>
        cursor ? (
          <div
            key={connectionId}
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 z-[100000] transition-transform duration-100 ease-linear motion-reduce:transition-none"
            style={{ transform: `translate(${cursor.x}px, ${cursor.y}px) scale(${1 / zoom})`, transformOrigin: "0 0" }}
          >
            <svg width="16" height="18" viewBox="0 0 16 18" fill="none" className="drop-shadow-sm">
              <path d="M1 1L15 8.2L8.4 9.6L5.4 16.4L1 1Z" fill={color} stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <span
              className="absolute top-4 left-3 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm"
              style={{ backgroundColor: color }}
            >
              {name.split(" ")[0]}
            </span>
          </div>
        ) : null,
      )}
    </>
  );
}

/** Copies a note's text into a new card on the board. The note stays on the whiteboard. */
function TurnIntoCardDialog({
  noteText,
  open,
  onOpenChange,
}: {
  noteText: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { dispatch, shareToken } = useBoardContext();
  const router = useRouter();
  const lists = useBoard(orderedLists, shallowEqual);
  const boardId = useBoard((s) => s.board.id);
  const [listId, setListId] = useState<string | undefined>(undefined);
  const target = listId ?? lists[0]?.id;
  const title = noteText.trim().replace(/\s+/g, " ").slice(0, LIMITS.cardTitle);

  const create = () => {
    if (!target || !title) return;
    dispatch({ type: "createCard", input: { id: createId(), listId: target, title } });
    onOpenChange(false);
    toast.success("Card added to the board", {
      action: shareToken ? undefined : { label: "View", onClick: () => router.push(`/b/${boardId}` as `/b/${string}`) },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Turn note into a card</DialogTitle>
          <DialogDescription>A new card with this text is added to the end of the list you pick.</DialogDescription>
        </DialogHeader>
        <blockquote className="line-clamp-4 rounded-md border-l-4 border-(--note) bg-muted/50 px-3 py-2 text-sm" data-note="yellow">
          {title}
        </blockquote>
        {lists.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add a list to the board first.</p>
        ) : (
          <Select value={target} onValueChange={setListId}>
            <SelectTrigger className="w-full" aria-label="List">
              <SelectValue placeholder="Pick a list" />
            </SelectTrigger>
            <SelectContent>
              {lists.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={create} disabled={!target || !title}>
            Create card
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

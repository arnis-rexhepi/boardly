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
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { ColorPicker } from "@/components/shared/color-picker";
import { CursorFlag } from "@/components/shared/cursor-flag";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { NOTE_COLORS, type NoteColor } from "@/lib/constants";
import { createId } from "@/lib/ids";
import { isTyping } from "@/lib/is-typing";
import { firstName } from "@/lib/names";
import { cn } from "@/lib/utils";
import { useCan } from "@/components/board/board-provider";
import { usePresence } from "@/components/board/realtime";
import { cameraToFit, zoomAround, type Camera } from "./camera";
import { StickyNote } from "./sticky-note";
import { TurnIntoCardDialog } from "./turn-into-card-dialog";

const NOTE_SIZE = { width: 208, height: 168 };
/** The board's shared whiteboard. Needs real-time, because the notes live in Liveblocks storage. */
export function Whiteboard() {
  const { enabled } = usePresence();
  if (!enabled) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Empty className="max-w-md rounded-2xl bg-card">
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

/** A place above every other note. */
function nextZ(notes: Liveblocks["Storage"]["notes"]): number {
  return Math.max(0, ...[...notes.values()].map((note) => note.get("z"))) + 1;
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

  // ---------- Shared changes ----------

  const addNote = useMutation(
    ({ storage, self }, at: { x: number; y: number }, noteColor: NoteColor) => {
      const id = createId();
      const notes = storage.get("notes");
      notes.set(
        id,
        new LiveObject({
          x: Math.round(at.x - NOTE_SIZE.width / 2),
          y: Math.round(at.y - NOTE_SIZE.height / 2),
          ...NOTE_SIZE,
          text: "",
          color: noteColor,
          authorId: self.id,
          z: nextZ(notes),
        }),
      );
      return id;
    },
    [],
  );

  const moveNote = useMutation(({ storage }, id: string, x: number, y: number) => {
    storage.get("notes").get(id)?.update({ x, y });
  }, []);

  const raiseNote = useMutation(({ storage }, id: string) => {
    const notes = storage.get("notes");
    notes.get(id)?.set("z", nextZ(notes));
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
      raiseNote(id);
    },
    [history, raiseNote],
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
          const pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
          return zoomAround(cam, pointer, Math.exp(-event.deltaY * 0.0015));
        }
        return { ...cam, x: cam.x - event.deltaX, y: cam.y - event.deltaY };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    const rect = viewport.current?.getBoundingClientRect();
    if (rect) setCamera((cam) => zoomAround(cam, { x: rect.width / 2, y: rect.height / 2 }, factor));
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
    const id = addNote(point, color);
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
      if (isTyping(event.target)) return;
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

  const othersByNote = new Map<string, string[]>();
  for (const [, other] of selectedByOthers) {
    if (other.note) othersByNote.set(other.note, [...(othersByNote.get(other.note) ?? []), other.color]);
  }

  return (
    // Clipped, not just hidden: focusing a note that is off screen would scroll the toolbar away.
    <div className="relative min-h-0 flex-1 overflow-clip">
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
          {/* Not sorted by height: moving a note in the page while it is dragged would make the browser drop it. */}
          {Object.entries(notes).map(([id, note]) => (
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
            <p className="text-xl font-bold">A blank canvas</p>
            <p className="mt-1 text-foreground/70">
              {canEdit
                ? "Double-click anywhere to add a sticky note, or press N. Everyone here sees changes as they happen."
                : "Nobody has added notes yet."}
            </p>
          </div>
        </div>
      ) : null}

      <div className="absolute bottom-4 left-1/2 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-2xl max-sm:bottom-16 bg-card p-1.5 shadow-lift">
        {canEdit ? (
          <>
            <Button size="sm" onClick={addAtCenter}>
              <PlusIcon /> Note
            </Button>
            <ColorPicker label="New note color" kind="note" colors={NOTE_COLORS} value={color} onChange={setColor} className="gap-1.5 px-1.5" />
            <span className="mx-0.5 h-5 w-px bg-border max-sm:hidden" />
            <ToolButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}>
              <Undo2Icon />
            </ToolButton>
            <ToolButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}>
              <Redo2Icon />
            </ToolButton>
            <span className="mx-0.5 h-5 w-px bg-border max-sm:hidden" />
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
            <CursorFlag name={firstName(name)} color={color} />
          </div>
        ) : null,
      )}
    </>
  );
}

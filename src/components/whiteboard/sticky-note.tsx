"use client";

import { KanbanSquareIcon, MoreHorizontalIcon, Trash2Icon } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NOTE_COLORS, type NoteColor } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Note } from "@/liveblocks.config";

type StickyNoteProps = {
  id: string;
  note: Note;
  editable: boolean;
  selected: boolean;
  /** True for a note this person just added, so they can write straight away. */
  startEditing: boolean;
  /** Colors of other people who have this note selected. */
  selectedBy: string[];
  zoom: number;
  onSelect: (id: string) => void;
  onMoveStart: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onMoveEnd: () => void;
  onTextChange: (id: string, text: string) => void;
  onColorChange: (id: string, color: NoteColor) => void;
  onDelete: (id: string) => void;
  onTurnIntoCard: (id: string) => void;
};

/** One sticky note: drag it around, double-click to write on it. */
export const StickyNote = memo(function StickyNote({
  id,
  note,
  editable,
  selected,
  startEditing,
  selectedBy,
  zoom,
  onSelect,
  onMoveStart,
  onMove,
  onMoveEnd,
  onTextChange,
  onColorChange,
  onDelete,
  onTurnIntoCard,
}: StickyNoteProps) {
  const [editing, setEditing] = useState(startEditing);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<{ startX: number; startY: number; noteX: number; noteY: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (editing) {
      const el = textarea.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing]);

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || editing) return;
    event.stopPropagation();
    onSelect(id);
    if (!editable) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startY: event.clientY, noteX: note.x, noteY: note.y, moved: false };
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (event.clientX - d.startX) / zoom;
    const dy = (event.clientY - d.startY) / zoom;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    if (!d.moved) {
      d.moved = true;
      onMoveStart(id);
    }
    onMove(id, Math.round(d.noteX + dx), Math.round(d.noteY + dy));
  };

  const onPointerUp = () => {
    if (drag.current?.moved) onMoveEnd();
    drag.current = null;
  };

  return (
    <div
      data-note={note.color}
      role="group"
      aria-label={note.text ? `Note: ${note.text.slice(0, 60)}` : "Empty note"}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (editable) setEditing(true);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && editable && !editing) {
          e.preventDefault();
          setEditing(true);
        }
      }}
      className={cn(
        "group/note absolute flex flex-col rounded-[3px] bg-(--note) text-[oklch(0.25_0.02_80)] shadow-[0_1px_1px_oklch(0_0_0/0.08),0_8px_20px_-10px_oklch(0_0_0/0.35)] outline-none select-none",
        editable && !editing && "cursor-grab active:cursor-grabbing",
        selected && "ring-2 ring-foreground/70",
        "focus-visible:ring-2 focus-visible:ring-ring",
      )}
      style={{
        transform: `translate(${note.x}px, ${note.y}px)`,
        width: note.width,
        minHeight: note.height,
        zIndex: note.z,
        boxShadow: selectedBy.length ? `0 0 0 2px ${selectedBy[0]}` : undefined,
      }}
    >
      <div className="flex h-7 items-center justify-end px-1 opacity-0 transition-opacity group-hover/note:opacity-100 group-focus-within/note:opacity-100">
        {editable ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Note options"
                className="text-current hover:bg-black/10"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Color</DropdownMenuLabel>
              <div className="flex gap-1.5 px-2 pb-2">
                {NOTE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    data-note={color}
                    aria-label={`${color} note`}
                    aria-pressed={note.color === color}
                    onClick={() => onColorChange(id, color)}
                    className={cn(
                      "size-6 rounded-full bg-(--note) ring-1 ring-black/10",
                      note.color === color && "ring-2 ring-foreground",
                    )}
                  />
                ))}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onTurnIntoCard(id)} disabled={!note.text.trim()}>
                <KanbanSquareIcon /> Turn into card
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => onDelete(id)}>
                <Trash2Icon /> Delete note
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {editing ? (
        <textarea
          ref={textarea}
          value={note.text}
          maxLength={1000}
          onChange={(e) => onTextChange(id, e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setEditing(false);
            }
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Note text"
          className="flex-1 resize-none bg-transparent px-4 pb-4 text-[15px] leading-snug font-medium outline-none"
          style={{ minHeight: note.height - 28 }}
        />
      ) : (
        <p className="flex-1 px-4 pb-4 text-[15px] leading-snug font-medium break-words whitespace-pre-wrap">
          {note.text || <span className="opacity-45">{editable ? "Double-click to write" : ""}</span>}
        </p>
      )}
    </div>
  );
});

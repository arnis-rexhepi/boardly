"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LIMITS } from "@/lib/constants";
import { createId } from "@/lib/ids";
import { useBoardContext } from "./board-provider";
import { useAddCard } from "./board-ui";

/**
 * The box for a new card or list. Enter adds it and keeps the box open for the next one;
 * Escape, or leaving it empty, closes it.
 */
function Composer({
  label,
  placeholder,
  submitLabel,
  maxLength,
  rows,
  onAdd,
  onClose,
}: {
  label: string;
  placeholder: string;
  submitLabel: string;
  maxLength: number;
  rows: number;
  onAdd: (title: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");

  const submit = () => {
    const value = title.trim();
    if (!value) return onClose();
    onAdd(value);
    setTitle("");
  };

  return (
    <div className="space-y-2">
      <textarea
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") onClose();
        }}
        onBlur={() => !title.trim() && onClose()}
        maxLength={maxLength}
        rows={rows}
        placeholder={placeholder}
        aria-label={label}
        className="block w-full resize-none rounded-lg bg-card px-3 py-2 text-[15px] shadow-card outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
      />
      <div className="flex items-center gap-1">
        {/* Keeps the cursor in the box, ready for the next one. */}
        <Button size="sm" onMouseDown={(e) => e.preventDefault()} onClick={submit}>
          {submitLabel}
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Cancel">
          <XIcon />
        </Button>
      </div>
    </div>
  );
}

/** Adds cards to one end of a list. */
export function CardComposer({ listId, atTop = false, onClose }: { listId: string; atTop?: boolean; onClose: () => void }) {
  const addCard = useAddCard();
  return (
    <Composer
      label="Card title"
      placeholder="What needs doing?"
      submitLabel="Add card"
      maxLength={LIMITS.cardTitle}
      rows={2}
      onAdd={(title) => addCard({ listId, title, ...(atTop && { afterCardId: null }) })}
      onClose={onClose}
    />
  );
}

/** "Add a card" at the bottom of a list. */
export function AddCard({ listId }: { listId: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <CardComposer listId={listId} onClose={() => setOpen(false)} />;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-muted-foreground outline-none transition-colors hover:bg-black/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
    >
      <PlusIcon className="size-4" /> Add a card
    </button>
  );
}

/** "Add another list" at the end of the board. */
export function AddList({ boardId, hasLists }: { boardId: string; hasLists: boolean }) {
  const { dispatch } = useBoardContext();
  const [open, setOpen] = useState(false);

  return (
    <div className="w-72 shrink-0">
      {open ? (
        <div className="rounded-xl bg-list p-2">
          <Composer
            label="List name"
            placeholder="List name"
            submitLabel="Add list"
            maxLength={LIMITS.listTitle}
            rows={1}
            onAdd={(title) => dispatch({ type: "createList", input: { boardId, id: createId(), title } })}
            onClose={() => setOpen(false)}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-12 w-full items-center gap-2 rounded-xl px-3.5 font-medium text-foreground/75 outline-none transition-colors hover:bg-list hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PlusIcon className="size-4" /> {hasLists ? "Add another list" : "Add a list"}
        </button>
      )}
    </div>
  );
}

"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { LIMITS } from "@/lib/constants";
import { createId } from "@/lib/ids";
import { cn } from "@/lib/utils";
import { useBoardContext } from "./board-provider";
import { useAddCard } from "./board-ui";

/**
 * "Add a card" at the bottom of a list. Enter saves and keeps the composer open
 * for the next card, like Trello; Escape closes it.
 */
export function CardComposer({ listId, autoOpen = false, onClose }: { listId: string; autoOpen?: boolean; onClose?: () => void }) {
  const addCard = useAddCard();
  const [open, setOpen] = useState(autoOpen);
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    setTitle("");
    onClose?.();
  };

  const submit = () => {
    const value = title.trim();
    if (!value) return close();
    addCard({ listId, title: value });
    setTitle("");
    inputRef.current?.focus();
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground outline-none transition-colors hover:bg-black/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
      >
        <PlusIcon className="size-4" /> Add a card
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <textarea
        ref={inputRef}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") close();
        }}
        onBlur={() => {
          if (!title.trim()) close();
        }}
        maxLength={LIMITS.cardTitle}
        rows={2}
        placeholder="What needs doing?"
        aria-label="Card title"
        className="block w-full resize-none rounded-lg border border-black/[0.06] bg-card px-3 py-2 text-[13.5px] shadow-card outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring dark:border-white/[0.06]"
      />
      <div className="flex items-center gap-1">
        <Button size="sm" onMouseDown={(e) => e.preventDefault()} onClick={submit}>
          Add card
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={close} aria-label="Cancel">
          <XIcon />
        </Button>
      </div>
    </div>
  );
}

/** "Add another list" at the end of the board. */
export function ListComposer({ boardId, hasLists }: { boardId: string; hasLists: boolean }) {
  const { dispatch } = useBoardContext();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const submit = () => {
    const value = title.trim();
    if (!value) return setOpen(false);
    dispatch({ type: "createList", input: { boardId, id: createId(), title: value } });
    setTitle("");
    inputRef.current?.focus();
  };

  return (
    <div className="w-[272px] shrink-0">
      {open ? (
        <div className="space-y-2 rounded-xl border border-(--list-border) bg-(--list-bg) p-2">
          <input
            ref={inputRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
              if (e.key === "Escape") setOpen(false);
            }}
            maxLength={LIMITS.listTitle}
            placeholder="List name"
            aria-label="List name"
            className="h-8 w-full rounded-md border bg-card px-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex items-center gap-1">
            <Button size="sm" onClick={submit}>
              Add list
            </Button>
            <Button size="icon-sm" variant="ghost" onClick={() => setOpen(false)} aria-label="Cancel">
              <XIcon />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "flex h-11 w-full items-center gap-2 rounded-xl border border-dashed border-black/15 px-3 text-sm font-medium text-foreground/70 outline-none transition-colors hover:border-black/25 hover:bg-white/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring dark:border-white/15 dark:hover:bg-white/5",
          )}
        >
          <PlusIcon className="size-4" /> {hasLists ? "Add another list" : "Add a list"}
        </button>
      )}
    </div>
  );
}

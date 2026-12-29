"use client";

import { CheckSquareIcon, MoreHorizontalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { LIMITS } from "@/lib/constants";
import { createId } from "@/lib/ids";
import type { CardDetails, ChecklistDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  createChecklistItem,
  deleteChecklist,
  deleteChecklistItem,
  renameChecklist,
  updateChecklistItem,
} from "@/server/actions/checklists";
import type { CardDetailsApi } from "./use-card-details";

const mapItems = (details: CardDetails, checklistId: string, change: (list: ChecklistDto) => ChecklistDto): CardDetails => ({
  ...details,
  checklists: details.checklists.map((c) => (c.id === checklistId ? change(c) : c)),
});

/** All checklists of a card. */
export function Checklists({ checklists, api, editable }: { checklists: ChecklistDto[]; api: CardDetailsApi; editable: boolean }) {
  if (checklists.length === 0) return null;
  return (
    <div className="space-y-6">
      {checklists.map((checklist) => (
        <Checklist key={checklist.id} checklist={checklist} api={api} editable={editable} />
      ))}
    </div>
  );
}

function Checklist({ checklist, api, editable }: { checklist: ChecklistDto; api: CardDetailsApi; editable: boolean }) {
  const done = checklist.items.filter((i) => i.done).length;
  const total = checklist.items.length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const [hideDone, setHideDone] = useState(false);
  const items = hideDone ? checklist.items.filter((i) => !i.done) : checklist.items;

  return (
    <section aria-label={checklist.title} className="space-y-2">
      <div className="flex items-center gap-2">
        <CheckSquareIcon className="size-4 text-muted-foreground" />
        <InlineText
          value={checklist.title}
          editable={editable}
          maxLength={LIMITS.checklistTitle}
          className="flex-1 text-sm font-semibold"
          onSave={(title) =>
            api.run(renameChecklist, { checklistId: checklist.id, title }, (d) =>
              mapItems(d, checklist.id, (c) => ({ ...c, title })),
            )
          }
        />
        {done > 0 ? (
          <Button variant="ghost" size="xs" onClick={() => setHideDone((v) => !v)}>
            {hideDone ? `Show done (${done})` : "Hide done"}
          </Button>
        ) : null}
        {editable ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${checklist.title}`}>
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                variant="destructive"
                onSelect={() =>
                  api.run(deleteChecklist, { checklistId: checklist.id }, (d) => ({
                    ...d,
                    checklists: d.checklists.filter((c) => c.id !== checklist.id),
                  }))
                }
              >
                <Trash2Icon /> Delete checklist
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <div className="flex items-center gap-2.5 pl-6">
        <span className="w-8 text-xs text-muted-foreground tabular-nums">{percent}%</span>
        <Progress value={percent} className={cn("h-1.5", percent === 100 && "[&>*]:bg-success")} aria-label={`${done} of ${total} done`} />
      </div>

      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.id} className="group/item flex items-start gap-2.5 rounded-md py-1 pr-1 pl-6 hover:bg-muted/60">
            <Checkbox
              checked={item.done}
              disabled={!editable}
              className="mt-0.5"
              aria-label={item.text}
              onCheckedChange={(value) => {
                const done = value === true;
                void api.run(updateChecklistItem, { itemId: item.id, done }, (d) =>
                  mapItems(d, checklist.id, (c) => ({
                    ...c,
                    items: c.items.map((i) => (i.id === item.id ? { ...i, done } : i)),
                  })),
                );
              }}
            />
            <InlineText
              value={item.text}
              editable={editable}
              maxLength={LIMITS.checklistItem}
              className={cn("flex-1 text-sm", item.done && "text-muted-foreground line-through")}
              onSave={(text) =>
                api.run(updateChecklistItem, { itemId: item.id, text }, (d) =>
                  mapItems(d, checklist.id, (c) => ({
                    ...c,
                    items: c.items.map((i) => (i.id === item.id ? { ...i, text } : i)),
                  })),
                )
              }
            />
            {editable ? (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Delete ${item.text}`}
                className="opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100"
                onClick={() =>
                  api.run(deleteChecklistItem, { itemId: item.id }, (d) =>
                    mapItems(d, checklist.id, (c) => ({ ...c, items: c.items.filter((i) => i.id !== item.id) })),
                  )
                }
              >
                <Trash2Icon />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {editable ? <AddItem checklistId={checklist.id} api={api} /> : null}
    </section>
  );
}

function AddItem({ checklistId, api }: { checklistId: string; api: CardDetailsApi }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  if (!open) {
    return (
      <Button variant="secondary" size="sm" className="ml-6" onClick={() => setOpen(true)}>
        <PlusIcon /> Add an item
      </Button>
    );
  }

  const submit = () => {
    const value = text.trim();
    if (!value) return setOpen(false);
    const id = createId();
    setText("");
    void api.run(createChecklistItem, { checklistId, id, text: value }, (d) =>
      mapItems(d, checklistId, (c) => ({
        ...c,
        items: [...c.items, { id, text: value, done: false, position: "~" }],
      })),
    );
  };

  return (
    <div className="space-y-2 pl-6">
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          }
        }}
        maxLength={LIMITS.checklistItem}
        placeholder="Add an item"
        aria-label="New checklist item"
        className="h-8 w-full rounded-md border bg-card px-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
      <div className="flex gap-1">
        <Button size="sm" onClick={submit}>
          Add
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** Text that turns into an input on click. Saves on Enter or blur, cancels on Escape. */
export function InlineText({
  value,
  editable,
  onSave,
  maxLength,
  className,
  multiline = false,
}: {
  value: string;
  editable: boolean;
  onSave: (value: string) => unknown;
  maxLength: number;
  className?: string;
  multiline?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing || !editable) {
    return (
      <span
        className={cn("min-w-0 rounded-sm break-words", editable && "cursor-text hover:bg-muted/70", className)}
        onClick={() => {
          if (!editable) return;
          setDraft(value);
          setEditing(true);
        }}
      >
        {value}
      </span>
    );
  }

  const save = () => {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== value) onSave(next);
  };

  const shared = {
    autoFocus: true,
    value: draft,
    maxLength,
    onBlur: save,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        save();
      }
      if (e.key === "Escape") {
        // Keep Escape from closing the whole dialog while editing text.
        e.stopPropagation();
        setEditing(false);
      }
    },
    className: cn("w-full min-w-0 rounded-md border bg-card px-2 py-1 outline-none focus:ring-2 focus:ring-ring", className),
  };

  return multiline ? (
    <textarea {...shared} rows={2} onChange={(e) => setDraft(e.target.value)} className={cn(shared.className, "resize-none")} />
  ) : (
    <input {...shared} onChange={(e) => setDraft(e.target.value)} />
  );
}

"use client";

import { MoreHorizontalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { EditableText } from "@/components/shared/editable-text";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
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

const changeChecklist = (details: CardDetails, id: string, change: (list: ChecklistDto) => Partial<ChecklistDto>): CardDetails => ({
  ...details,
  checklists: details.checklists.map((c) => (c.id === id ? { ...c, ...change(c) } : c)),
});

/** All checklists of a card. */
export function Checklists({ checklists, api, editable }: { checklists: ChecklistDto[]; api: CardDetailsApi; editable: boolean }) {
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
        <EditableText
          value={checklist.title}
          label="Checklist title"
          editable={editable}
          maxLength={LIMITS.checklistTitle}
          className="flex-1 text-base font-bold"
          onSave={(title) =>
            api.run(renameChecklist, { checklistId: checklist.id, title }, (d) =>
              changeChecklist(d, checklist.id, () => ({ title })),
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

      {total > 0 ? (
        <div className="flex items-center gap-3">
          <Progress value={percent} className={cn("h-2", percent === 100 && "[&>*]:bg-success")} aria-label={`${done} of ${total} done`} />
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {done} of {total}
          </span>
        </div>
      ) : null}

      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.id} className="group/item flex items-start gap-2.5 -mx-1.5 rounded-md px-1.5 py-1 hover:bg-muted/60">
            <Checkbox
              checked={item.done}
              disabled={!editable}
              className="mt-0.5"
              aria-label={item.text}
              onCheckedChange={(value) => {
                const done = value === true;
                void api.run(updateChecklistItem, { itemId: item.id, done }, (d) =>
                  changeChecklist(d, checklist.id, (c) => ({
                    items: c.items.map((i) => (i.id === item.id ? { ...i, done } : i)),
                  })),
                );
              }}
            />
            <EditableText
              value={item.text}
              label="Checklist item"
              editable={editable}
              maxLength={LIMITS.checklistItem}
              className={cn("flex-1 text-sm", item.done && "text-muted-foreground line-through")}
              onSave={(text) =>
                api.run(updateChecklistItem, { itemId: item.id, text }, (d) =>
                  changeChecklist(d, checklist.id, (c) => ({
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
                    changeChecklist(d, checklist.id, (c) => ({ items: c.items.filter((i) => i.id !== item.id) })),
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
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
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
      changeChecklist(d, checklistId, (c) => ({
        items: [...c.items, { id, text: value, done: false, position: "~" }],
      })),
    );
  };

  return (
    <div className="space-y-2">
      <Input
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

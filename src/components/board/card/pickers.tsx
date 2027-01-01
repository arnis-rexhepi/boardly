"use client";

import { format, parse } from "date-fns";
import { CheckIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { ColorPicker } from "@/components/shared/color-picker";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LABEL_COLORS, LIMITS } from "@/lib/constants";
import { createId } from "@/lib/ids";
import type { CardSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { shallowEqual, useBoard, useBoardContext } from "../board-provider";

type PickerProps = { card: CardSummary; children: React.ReactNode };

function PickerHeading({ children }: { children: React.ReactNode }) {
  return <p className="px-1 pb-2 text-xs font-semibold text-muted-foreground">{children}</p>;
}

/** Toggle labels on a card, and create or rename board labels in place. */
export function LabelPicker({ card, children }: PickerProps) {
  const { dispatch } = useBoardContext();
  const labels = useBoard((s) => Object.values(s.labels), shallowEqual);
  const boardId = useBoard((s) => s.board.id);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; name: string; color: string } | null>(null);
  const shown = labels.filter((l) => l.name.toLowerCase().includes(query.trim().toLowerCase()));

  const save = () => {
    if (!editing) return;
    const name = editing.name.trim();
    if (editing.id) dispatch({ type: "updateLabel", input: { labelId: editing.id, name, color: editing.color } });
    else {
      const id = createId();
      dispatch({ type: "createLabel", input: { boardId, id, name, color: editing.color } });
      dispatch({ type: "toggleCardLabel", input: { cardId: card.id, labelId: id, on: true } });
    }
    setEditing(null);
  };

  return (
    <Popover onOpenChange={() => setEditing(null)}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        {editing ? (
          <div className="space-y-3 p-1">
            <PickerHeading>{editing.id ? "Edit label" : "New label"}</PickerHeading>
            <div data-color={editing.color} className="chip flex h-8 items-center rounded-md px-3 text-sm font-semibold">
              {editing.name || "\u00a0"}
            </div>
            <Input
              autoFocus
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && save()}
              maxLength={LIMITS.labelName}
              placeholder="Name (optional)"
              aria-label="Label name"
            />
            <ColorPicker
              label="Label color"
              kind="color"
              colors={LABEL_COLORS}
              value={editing.color}
              onChange={(color) => setEditing({ ...editing, color })}
              className="grid grid-cols-5"
            />
            <div className="flex gap-1">
              <Button size="sm" onClick={save}>
                {editing.id ? "Save" : "Create"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                Back
              </Button>
              {editing.id ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-destructive hover:text-destructive"
                  onClick={() => {
                    dispatch({ type: "deleteLabel", input: { labelId: editing.id! } });
                    setEditing(null);
                  }}
                >
                  Delete
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search labels"
              aria-label="Search labels"
              className="mb-2"
            />
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {shown.map((label) => {
                const on = card.labelIds.includes(label.id);
                return (
                  <li key={label.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => dispatch({ type: "toggleCardLabel", input: { cardId: card.id, labelId: label.id, on: !on } })}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className={cn(
                          "flex size-4 shrink-0 items-center justify-center rounded-sm border",
                          on && "border-primary bg-primary text-primary-foreground",
                        )}
                      >
                        {on ? <CheckIcon className="size-3" /> : null}
                      </span>
                      <span
                        data-color={label.color}
                        className="chip flex h-7 min-w-0 flex-1 items-center truncate rounded-md px-2.5 text-left text-xs font-semibold"
                      >
                        {label.name}
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Edit ${label.name || label.color} label`}
                      onClick={() => setEditing({ id: label.id, name: label.name, color: label.color })}
                    >
                      <PencilIcon />
                    </Button>
                  </li>
                );
              })}
              {shown.length === 0 ? <li className="px-1 py-2 text-sm text-muted-foreground">No labels found.</li> : null}
            </ul>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              onClick={() => setEditing({ id: null, name: query.trim(), color: LABEL_COLORS[0] })}
            >
              <PlusIcon /> Create a label
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Assign or unassign workspace members. Guests can't be assigned work. */
export function PeoplePicker({ card, children }: PickerProps) {
  const { dispatch } = useBoardContext();
  const members = useBoard((s) => s.members.filter((m) => m.role !== "guest"), shallowEqual);
  const [query, setQuery] = useState("");
  const shown = members.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search people"
          aria-label="Search people"
          className="mb-2"
        />
        <ul className="max-h-64 space-y-0.5 overflow-y-auto">
          {shown.map((member) => {
            const on = card.assigneeIds.includes(member.id);
            return (
              <li key={member.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => dispatch({ type: "toggleAssignee", input: { cardId: card.id, userId: member.id, on: !on } })}
                  className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <UserAvatar user={member} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{member.name}</span>
                  {on ? <CheckIcon className="size-4 text-brand" /> : null}
                </button>
              </li>
            );
          })}
          {shown.length === 0 ? <li className="px-1 py-2 text-sm text-muted-foreground">No one found.</li> : null}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** Pick a due date and time, or remove it. */
export function DuePicker({ card, children }: PickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2">
        <DueForm card={card} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

/** Exists only while the picker is open, so it always starts from the card's current date. */
function DueForm({ card, onDone }: { card: CardSummary; onDone: () => void }) {
  const { dispatch } = useBoardContext();
  const current = card.dueAt ? new Date(card.dueAt) : undefined;
  const [day, setDay] = useState(current);
  const [time, setTime] = useState(current ? format(current, "HH:mm") : "17:00");

  const save = (dueAt: string | null) => {
    dispatch({ type: "updateCard", input: { cardId: card.id, dueAt } });
    onDone();
  };

  return (
    <>
      <Calendar mode="single" selected={day} onSelect={setDay} defaultMonth={day} />
      <div className="flex items-center gap-2 border-t px-1 pt-2">
        <label htmlFor="due-time" className="text-xs font-medium text-muted-foreground">
          Time
        </label>
        <Input id="due-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-auto" />
      </div>
      <div className="flex gap-1 px-1 pt-2">
        <Button
          size="sm"
          disabled={!day || !time}
          onClick={() => day && save(parse(time, "HH:mm", day).toISOString())}
        >
          Save
        </Button>
        {current ? (
          <Button size="sm" variant="ghost" onClick={() => save(null)}>
            Remove
          </Button>
        ) : null}
      </div>
    </>
  );
}

/** Pick a color cover, or remove the current cover. Image covers are chosen from attachments. */
export function CoverPicker({ card, children }: PickerProps) {
  const { dispatch } = useBoardContext();
  const hasCover = Boolean(card.coverColor || card.coverImageUrl);
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-3">
        <PickerHeading>Cover color</PickerHeading>
        <ColorPicker
          label="Cover color"
          kind="color"
          colors={LABEL_COLORS}
          value={card.coverColor}
          onChange={(coverColor) => dispatch({ type: "updateCard", input: { cardId: card.id, coverColor } })}
          className="grid grid-cols-5"
        />
        <p className="mt-3 text-xs text-muted-foreground">Tip: any image attachment can be the cover.</p>
        {hasCover ? (
          <Button
            variant="secondary"
            size="sm"
            className="mt-3 w-full"
            onClick={() =>
              dispatch({ type: "updateCard", input: { cardId: card.id, coverColor: null, coverAttachmentId: null } })
            }
          >
            Remove cover
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

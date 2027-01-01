"use client";

import { format } from "date-fns";
import { CheckSquareIcon, PaintbrushIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LIMITS } from "@/lib/constants";
import { dueStatus } from "@/lib/filters";
import { createId } from "@/lib/ids";
import type { CardSummary } from "@/lib/types";
import { createChecklist } from "@/server/actions/checklists";
import { useAssignees, useBoardContext, useCardLabels } from "../board-provider";
import { UploadButton } from "./attachments";
import { CoverPicker, DuePicker, LabelPicker, PeoplePicker } from "./pickers";
import type { CardDetailsApi } from "./use-card-details";

/** Who a card is for, its labels and due date, and buttons to add more to it. */
export function CardFacts({ card, api, editable }: { card: CardSummary; api: CardDetailsApi; editable: boolean }) {
  const { dispatch, uploads } = useBoardContext();
  const assignees = useAssignees(card);
  const labels = useCardLabels(card);
  const dueText = card.dueAt && format(new Date(card.dueAt), "MMM d, h:mm a");

  return (
    <dl className="space-y-2.5">
      {editable || assignees.length > 0 ? (
        <Field label="People">
          {assignees.map((person) => (
            <Tooltip key={person.id}>
              <TooltipTrigger asChild>
                <span>
                  <UserAvatar user={person} />
                </span>
              </TooltipTrigger>
              <TooltipContent>{person.name}</TooltipContent>
            </Tooltip>
          ))}
          {editable ? (
            <PeoplePicker card={card}>
              <AddButton label="Assign people" text={assignees.length === 0 ? "Assign" : undefined} />
            </PeoplePicker>
          ) : null}
        </Field>
      ) : null}

      {editable || labels.length > 0 ? (
        <Field label="Labels">
          {labels.map((label) => (
            <span
              key={label.id}
              data-color={label.color}
              className="chip flex h-7 min-w-10 items-center rounded-lg px-2.5 font-bold"
            >
              {label.name}
            </span>
          ))}
          {editable ? (
            <LabelPicker card={card}>
              <AddButton label="Edit labels" text={labels.length === 0 ? "Add" : undefined} />
            </LabelPicker>
          ) : null}
        </Field>
      ) : null}

      {editable || dueText ? (
        <Field label="Due">
          {dueText ? (
            <Checkbox
              checked={card.dueCompleted}
              disabled={!editable}
              aria-label="Mark as done"
              onCheckedChange={(value) =>
                dispatch({ type: "updateCard", input: { cardId: card.id, dueCompleted: value === true } })
              }
            />
          ) : null}
          {editable ? (
            <DuePicker card={card}>
              {dueText ? (
                <Button variant="secondary" size="sm">
                  {dueText}
                </Button>
              ) : (
                <AddButton label="Set a due date" text="Set a date" />
              )}
            </DuePicker>
          ) : (
            <span>{dueText}</span>
          )}
          <DueBadge status={dueStatus(card)} />
        </Field>
      ) : null}

      {editable ? (
        <Field label="Add">
          <AddChecklist cardId={card.id} api={api} />
          {uploads ? <UploadButton cardId={card.id} api={api} label="File" /> : null}
          <CoverPicker card={card}>
            <Button variant="secondary" size="sm">
              <PaintbrushIcon /> Cover
            </Button>
          </CoverPicker>
        </Field>
      ) : null}
    </dl>
  );
}

/** One line of facts: a label on the left, its values on the right. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-14 shrink-0 leading-8 text-muted-foreground">{label}</dt>
      <dd className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-1.5">{children}</dd>
    </div>
  );
}

/** A plus button, with words next to it while there is nothing to show yet. */
function AddButton({ label, text, ...props }: React.ComponentProps<typeof Button> & { label: string; text?: string }) {
  return (
    <Button variant="secondary" size={text ? "sm" : "icon-sm"} aria-label={label} {...props}>
      <PlusIcon />
      {text}
    </Button>
  );
}

function DueBadge({ status }: { status: ReturnType<typeof dueStatus> }) {
  if (status === "overdue") return <span className="font-bold text-destructive">Overdue</span>;
  if (status === "soon") return <span className="rounded-md bg-warning px-2 py-px text-xs font-bold text-black/80">Due soon</span>;
  if (status === "done") return <span className="font-bold text-success">Done</span>;
  return null;
}

function AddChecklist({ cardId, api }: { cardId: string; api: CardDetailsApi }) {
  const [open, setOpen] = useState(false);

  const submit = (form: FormData) => {
    const title = String(form.get("title")).trim();
    setOpen(false);
    if (!title) return;
    const id = createId();
    void api.run(createChecklist, { cardId, id, title }, (d) => ({
      ...d,
      checklists: [...d.checklists, { id, title, position: "~", items: [] }],
    }));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="secondary" size="sm">
          <CheckSquareIcon /> Checklist
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <form action={submit} className="flex gap-1.5">
          <Input
            name="title"
            defaultValue="Checklist"
            onFocus={(e) => e.target.select()}
            maxLength={LIMITS.checklistTitle}
            aria-label="Checklist title"
          />
          <Button className="h-8">Add</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

"use client";

import { format } from "date-fns";
import {
  AlignLeftIcon,
  CalendarIcon,
  CheckSquareIcon,
  MessageSquareIcon,
  PaperclipIcon,
  PencilIcon,
} from "lucide-react";
import Image from "next/image";
import { memo } from "react";
import { AvatarStack } from "@/components/shared/user-avatar";
import { dueStatus } from "@/lib/filters";
import { firstName } from "@/lib/names";
import type { CardSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAssignees, useCardLabels } from "./board-provider";
import { usePresence } from "./realtime";

type CardTileProps = {
  card: CardSummary;
  /** True while this card is open in the side panel. */
  open?: boolean;
  dragging?: boolean;
  overlay?: boolean;
  onOpen?: () => void;
  /** Drag-and-drop attributes and listeners from dnd-kit. */
  dragProps?: React.HTMLAttributes<HTMLDivElement>;
};

const DUE_STYLES = {
  overdue: "bg-destructive/12 text-destructive",
  soon: "bg-warning/18 text-[color-mix(in_oklch,var(--warning)_70%,var(--foreground))]",
  done: "bg-success/15 text-success",
  later: "text-muted-foreground",
} as const;

/** One card on the board: cover, labels, title and small status badges. */
export const CardTile = memo(function CardTile({
  card,
  open = false,
  dragging = false,
  overlay = false,
  onOpen,
  dragProps,
}: CardTileProps) {
  const due = dueStatus(card);
  const { viewersByCard, editorsByCard } = usePresence();
  const viewers = viewersByCard.get(card.id) ?? [];
  const editor = editorsByCard.get(card.id)?.[0];
  const labels = useCardLabels(card);
  const assignees = useAssignees(card);
  const hasBadges =
    card.dueAt || card.hasDescription || card.commentCount || card.attachmentCount || card.checklistTotal || assignees.length;

  return (
    <div
      {...dragProps}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" && onOpen) {
          e.preventDefault();
          onOpen();
          return;
        }
        dragProps?.onKeyDown?.(e);
      }}
      aria-label={card.title}
      className={cn(
        "group/card relative block w-full overflow-hidden rounded-lg bg-card text-left shadow-card outline-none transition-[box-shadow,transform,opacity]",
        "hover:shadow-[0_2px_8px_-2px_oklch(0_0_0/0.2)] focus-visible:ring-2 focus-visible:ring-ring",
        open && "ring-2 ring-primary",
        dragging && "opacity-40",
        overlay && "rotate-[2deg] cursor-grabbing shadow-lift",
      )}
      style={editor ? { boxShadow: `0 0 0 2px ${editor.color}` } : undefined}
    >
      {card.coverImageUrl ? (
        <div className="relative h-32 w-full bg-muted">
          <Image src={card.coverImageUrl} alt="" fill sizes="272px" className="object-cover" draggable={false} />
        </div>
      ) : card.coverColor ? (
        <div data-color={card.coverColor} className="swatch h-8 w-full" />
      ) : null}

      <div className="space-y-1.5 px-3 py-2.5">
        {labels.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {labels.map((label) =>
              label.name ? (
                <span key={label.id} data-color={label.color} className="chip rounded-md px-2 py-px text-xs leading-[1.125rem] font-bold">
                  {label.name}
                </span>
              ) : (
                <span key={label.id} data-color={label.color} className="swatch h-1.5 w-8 rounded-full" aria-label={`${label.color} label`} />
              ),
            )}
          </div>
        ) : null}

        <p className="text-[15px] leading-snug font-medium break-words text-card-foreground">{card.title}</p>

        {hasBadges ? (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[13px] text-muted-foreground">
            {card.dueAt && due ? (
              <span className={cn("inline-flex items-center gap-1 rounded-md font-medium", due !== "later" && "px-1.5 py-px", DUE_STYLES[due])}>
                <CalendarIcon className="size-3.5" />
                {format(new Date(card.dueAt), "MMM d")}
              </span>
            ) : null}
            {card.hasDescription ? <AlignLeftIcon className="size-3.5" aria-label="Has a description" /> : null}
            {card.commentCount > 0 ? (
              <span className="inline-flex items-center gap-1" aria-label={`${card.commentCount} ${card.commentCount === 1 ? "comment" : "comments"}`}>
                <MessageSquareIcon className="size-3.5" />
                {card.commentCount}
              </span>
            ) : null}
            {card.attachmentCount > 0 ? (
              <span className="inline-flex items-center gap-1" aria-label={`${card.attachmentCount} ${card.attachmentCount === 1 ? "attachment" : "attachments"}`}>
                <PaperclipIcon className="size-3.5" />
                {card.attachmentCount}
              </span>
            ) : null}
            {card.checklistTotal > 0 ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md",
                  card.checklistDone === card.checklistTotal && "bg-success/15 px-1.5 py-px font-medium text-success",
                )}
              >
                <CheckSquareIcon className="size-3.5" />
                {card.checklistDone}/{card.checklistTotal}
              </span>
            ) : null}
            {assignees.length > 0 ? <AvatarStack users={assignees} max={3} className="ml-auto" /> : null}
          </div>
        ) : null}
      </div>

      {editor ? (
        <span
          className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm"
          style={{ backgroundColor: editor.color }}
        >
          <PencilIcon className="size-2.5" />
          {firstName(editor.name)} is editing
        </span>
      ) : viewers.length > 0 ? (
        <span className="absolute top-1.5 right-1.5 flex -space-x-1">
          {viewers.slice(0, 3).map((v) => (
            <span
              key={v.id}
              title={`${v.name} has this card open`}
              className="size-2.5 rounded-full ring-2 ring-card"
              style={{ backgroundColor: v.color }}
            />
          ))}
        </span>
      ) : null}
    </div>
  );
});

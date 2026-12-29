"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArchiveIcon, MoreHorizontalIcon, PlusIcon } from "lucide-react";
import { memo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LIMITS } from "@/lib/constants";
import { matchesFilters } from "@/lib/filters";
import { sortByPosition } from "@/lib/ordering";
import type { CardSummary, ListDto } from "@/lib/types";
import { cn } from "@/lib/utils";
import { shallowEqual, useBoard, useBoardContext, useCan } from "./board-provider";
import { BODY_PREFIX } from "./drag-columns";
import { useAddCard, useBoardUi } from "./board-ui";
import { CardTile } from "./card-tile";
import { CardComposer } from "./composers";
import { usePresence } from "./realtime";

/** Cards of one list in display order, after filters. Re-renders only when these cards change. */
function useVisibleCards(listId: string, overrideIds: string[] | undefined): CardSummary[] {
  const { filters } = useBoardUi();
  const cards = useBoard(
    (s) => sortByPosition(Object.values(s.cards).filter((c) => c.listId === listId)),
    shallowEqual,
  );
  const allCards = useBoard((s) => s.cards);
  if (overrideIds) return overrideIds.flatMap((id) => allCards[id] ?? []);
  return cards.filter((card) => matchesFilters(card, filters));
}

/** A card that can be dragged within and between lists. */
const SortableCard = memo(function SortableCard({ card, disabled }: { card: CardSummary; disabled: boolean }) {
  const { openCard } = useBoardUi();
  const { viewersByCard, editorsByCard } = usePresence();
  const labels = useBoard((s) => card.labelIds.flatMap((id) => s.labels[id] ?? []), shallowEqual);
  const assignees = useBoard((s) => s.members.filter((m) => card.assigneeIds.includes(m.id)), shallowEqual);
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", listId: card.listId },
    disabled,
  });

  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className="touch-manipulation">
      <CardTile
        // Space picks the card up for keyboard dragging; Enter opens it.
        dragProps={disabled ? undefined : { ...attributes, ...listeners, "aria-roledescription": "Draggable card" }}
        card={card}
        labels={labels}
        assignees={assignees}
        editors={editorsByCard.get(card.id)}
        viewers={viewersByCard.get(card.id)}
        dragging={isDragging}
        onOpen={() => openCard(card.id)}
      />
    </li>
  );
});

function ListTitle({ list, editable }: { list: ListDto; editable: boolean }) {
  const { dispatch } = useBoardContext();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(list.title);

  if (!editing || !editable) {
    return (
      <h3
        className={cn("min-w-0 flex-1 truncate px-1.5 py-1 text-sm font-semibold", editable && "cursor-text")}
        onClick={() => {
          if (!editable) return;
          setValue(list.title);
          setEditing(true);
        }}
      >
        {list.title}
      </h3>
    );
  }

  const save = () => {
    setEditing(false);
    const title = value.trim();
    if (title && title !== list.title) dispatch({ type: "renameList", input: { listId: list.id, title } });
  };

  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") save();
        if (e.key === "Escape") setEditing(false);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      maxLength={LIMITS.listTitle}
      aria-label="List name"
      className="h-7 min-w-0 flex-1 rounded-md border bg-card px-1.5 text-sm font-semibold outline-none focus:ring-2 focus:ring-ring"
    />
  );
}

type ListColumnProps = {
  list: ListDto;
  /** While dragging, the canvas decides which cards show where. */
  overrideIds?: string[];
};

/** A list: its header, its cards (sortable) and the "add a card" composer. */
export const ListColumn = memo(function ListColumn({ list, overrideIds }: ListColumnProps) {
  const { dispatch } = useBoardContext();
  const canEdit = useCan("board:edit");
  const cards = useVisibleCards(list.id, overrideIds);
  const total = useBoard((s) => Object.values(s.cards).filter((c) => c.listId === list.id).length);
  const [composerAtTop, setComposerAtTop] = useState(false);

  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: list.id,
    data: { type: "list" },
    disabled: !canEdit,
  });
  const { setNodeRef: setBodyRef } = useDroppable({ id: `${BODY_PREFIX}${list.id}`, data: { type: "list-body", listId: list.id } });

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={list.title}
      className={cn(
        "flex max-h-full w-[272px] shrink-0 snap-start flex-col rounded-xl border border-(--list-border) bg-(--list-bg) shadow-[0_1px_0_oklch(0_0_0/0.03)]",
        isDragging && "opacity-40",
      )}
    >
      <header
        className={cn("flex items-center gap-1 px-2 pt-2 pb-1", canEdit && "cursor-grab active:cursor-grabbing")}
        {...attributes}
        {...listeners}
        aria-roledescription="Draggable list"
      >
        <ListTitle list={list} editable={canEdit} />
        <span className="px-1 text-xs text-muted-foreground tabular-nums" aria-label={total === 1 ? "1 card" : `${total} cards`}>
          {cards.length !== total ? `${cards.length}/${total}` : total}
        </span>
        {canEdit ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${list.title}`} onPointerDown={(e) => e.stopPropagation()}>
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48">
              <DropdownMenuItem onSelect={() => setComposerAtTop(true)}>
                <PlusIcon /> Add card to top
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => dispatch({ type: "archiveList", input: { listId: list.id } })}>
                <ArchiveIcon /> Archive list
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </header>

      {composerAtTop && canEdit ? (
        <div className="px-2 pb-2">
          <TopComposer listId={list.id} onClose={() => setComposerAtTop(false)} />
        </div>
      ) : null}

      <div ref={setBodyRef} className="scrollbar-thin min-h-2 flex-1 overflow-y-auto px-2 pb-1">
        <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2 pb-1">
            {cards.map((card) => (
              <SortableCard key={card.id} card={card} disabled={!canEdit} />
            ))}
          </ol>
        </SortableContext>
        {cards.length === 0 && total > 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">No cards match the filters</p>
        ) : null}
      </div>

      {canEdit ? (
        <div className="px-2 pt-1 pb-2">
          <CardComposer listId={list.id} />
        </div>
      ) : null}
    </section>
  );
});

/** Composer that adds cards to the top of the list instead of the bottom. */
function TopComposer({ listId, onClose }: { listId: string; onClose: () => void }) {
  const addCard = useAddCard();
  const [title, setTitle] = useState("");
  const submit = () => {
    const value = title.trim();
    if (!value) return onClose();
    addCard({ listId, title: value, afterCardId: null });
    setTitle("");
  };
  return (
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
      rows={2}
      maxLength={LIMITS.cardTitle}
      placeholder="New card at the top"
      aria-label="Card title"
      className="block w-full resize-none rounded-lg border bg-card px-3 py-2 text-[13.5px] shadow-card outline-none focus:ring-2 focus:ring-ring"
    />
  );
}

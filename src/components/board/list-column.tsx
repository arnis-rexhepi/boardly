"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArchiveIcon, MoreHorizontalIcon, PlusIcon } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { EditableText } from "@/components/shared/editable-text";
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
import { cardsIn } from "./board-state";
import { useBoardUi } from "./board-ui";
import { CardTile } from "./card-tile";
import { AddCard, CardComposer } from "./composers";
import { BODY_PREFIX } from "./drag-columns";

/** Cards of one list in display order, after filters. Re-renders only when these cards change. */
function useVisibleCards(listId: string, overrideIds: string[] | undefined): CardSummary[] {
  const { filters } = useBoardUi();
  const cards = useBoard(
    (s) => sortByPosition(cardsIn(s, listId)),
    shallowEqual,
  );
  const allCards = useBoard((s) => s.cards);
  if (overrideIds) return overrideIds.flatMap((id) => allCards[id] ?? []);
  return cards.filter((card) => matchesFilters(card, filters));
}

/** A card that can be dragged within and between lists. */
const SortableCard = memo(function SortableCard({ card, disabled }: { card: CardSummary; disabled: boolean }) {
  const { openCard, openCardId } = useBoardUi();
  const open = openCardId === card.id;
  const tile = useRef<HTMLLIElement>(null);
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", listId: card.listId },
    disabled,
  });

  // The open card takes room on the right, which can push its tile out of view.
  useEffect(() => {
    if (open) tile.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open]);

  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        tile.current = node;
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="touch-manipulation"
    >
      <CardTile
        // Space picks the card up for keyboard dragging; Enter opens it.
        dragProps={disabled ? undefined : { ...attributes, ...listeners, "aria-roledescription": "Draggable card" }}
        card={card}
        open={open}
        dragging={isDragging}
        onOpen={() => openCard(card.id)}
      />
    </li>
  );
});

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
  const total = useBoard((s) => cardsIn(s, list.id).length);
  const [composerAtTop, setComposerAtTop] = useState(false);
  const addAtTop = useRef(false);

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
        "flex max-h-full w-72 shrink-0 snap-start flex-col rounded-xl bg-list",
        isDragging && "opacity-40",
      )}
    >
      <header
        className={cn("flex items-center gap-1 px-2 pt-2 pb-0.5", canEdit && "cursor-grab active:cursor-grabbing")}
        {...attributes}
        {...listeners}
        aria-roledescription="Draggable list"
      >
        <h3 className="flex min-w-0 flex-1 text-base font-bold">
          <EditableText
            value={list.title}
            label="List name"
            editable={canEdit}
            maxLength={LIMITS.listTitle}
            onSave={(title) => dispatch({ type: "renameList", input: { listId: list.id, title } })}
            className="truncate px-1.5 py-1"
          />
        </h3>
        <span className="px-1 text-sm text-muted-foreground tabular-nums" aria-label={total === 1 ? "1 card" : `${total} cards`}>
          {cards.length !== total ? `${cards.length}/${total}` : total}
        </span>
        {canEdit ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${list.title}`} onPointerDown={(e) => e.stopPropagation()}>
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="w-48"
              // Opened only once the menu is gone, which would take the focus back and close the box again.
              onCloseAutoFocus={(e) => {
                if (!addAtTop.current) return;
                addAtTop.current = false;
                e.preventDefault();
                setComposerAtTop(true);
              }}
            >
              <DropdownMenuItem onSelect={() => void (addAtTop.current = true)}>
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
          <CardComposer listId={list.id} atTop onClose={() => setComposerAtTop(false)} />
        </div>
      ) : null}

      {/* The space at the top leaves room for the outline of an open card. */}
      <div ref={setBodyRef} className="scrollbar-thin min-h-2 flex-1 overflow-y-auto px-2 pt-1 pb-1">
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
          <AddCard listId={list.id} />
        </div>
      ) : null}
    </section>
  );
});

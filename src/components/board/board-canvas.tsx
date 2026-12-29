"use client";

import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useCallback, useId, useRef, useState } from "react";
import { matchesFilters } from "@/lib/filters";
import { neighbourAbove } from "@/lib/ordering";
import { cardsByList, orderedLists, type BoardState } from "./board-state";
import { shallowEqual, useBoard, useBoardContext, useCan } from "./board-provider";
import { useBoardUi } from "./board-ui";
import { CardTile } from "./card-tile";
import { ListComposer } from "./composers";
import { BODY_PREFIX, cardKeyboardTarget, containerOf, type Columns } from "./drag-columns";
import { LiveCursors, useCursorTracking } from "./live-cursors";
import { ListColumn } from "./list-column";

type Active = { type: "card" | "list"; id: string } | null;

/**
 * The board: lists side by side, cards inside them, all draggable with mouse,
 * touch or keyboard. While a card is dragged we keep our own copy of which card
 * ids sit in which list (`columns`), so the card can move between lists smoothly
 * before anything is saved. On drop, one moveCard command goes to the server.
 */
export function BoardCanvas() {
  const { store, dispatch } = useBoardContext();
  const { filters } = useBoardUi();
  const canEdit = useCan("board:edit");
  const boardId = useBoard((s) => s.board.id);
  const lists = useBoard(orderedLists, shallowEqual);
  const dndId = useId();
  const [active, setActive] = useState<Active>(null);
  const [columns, setColumns] = useState<Columns | null>(null);
  const columnsRef = useRef<Columns | null>(null);
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const cursorHandlers = useCursorTracking(contentRef);

  const keyboardCoordinates: KeyboardCoordinateGetter = useCallback(
    (event, args) => {
      const { active: dragged, over, collisionRect, droppableRects } = args.context;
      if (dragged?.data.current?.type === "list") return sortableKeyboardCoordinates(event, args);
      if (!event.code.startsWith("Arrow") || !dragged || !collisionRect) return;
      event.preventDefault();
      const target = cardKeyboardTarget(
        columnsRef.current ?? {},
        orderedLists(store.getState()).map((l) => l.id),
        String(dragged.id),
        over ? String(over.id) : null,
        event.code,
      );
      const rect = target ? droppableRects.get(target) : undefined;
      if (!rect) return;
      // Going down, line up the bottom edges so a short card clears a taller one.
      return { x: rect.left, y: event.code === "ArrowDown" ? rect.bottom - collisionRect.height : rect.top };
    },
    [store],
  );

  const sensors = useSensors(
    // A small distance keeps plain clicks working as "open card".
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // On touch screens, a short press starts a drag so the board can still scroll.
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  );

  const updateColumns = (next: Columns | null) => {
    columnsRef.current = next;
    setColumns(next);
  };

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const type = args.active.data.current?.type;
    if (type === "list") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((c) => c.data.current?.type === "list"),
      });
    }

    const cols = columnsRef.current ?? {};
    const hits = pointerWithin(args);
    // The pointer is over a list (its header, body or composer): aim at the closest card in it.
    const hitList = hits.map((h) => containerOf(cols, h.id)).find((id): id is string => id !== null && id in cols);
    if (hitList) {
      const cardsInList = args.droppableContainers.filter((c) => cols[hitList].includes(String(c.id)));
      if (cardsInList.length > 0) {
        const closest = closestCenter({ ...args, droppableContainers: cardsInList });
        lastOverId.current = closest[0]?.id ?? lastOverId.current;
        return closest;
      }
      lastOverId.current = `${BODY_PREFIX}${hitList}`;
      return [{ id: lastOverId.current }];
    }

    // Between lists: stay on the last target so the card doesn't jump around.
    if (lastOverId.current) return [{ id: lastOverId.current }];
    return closestCorners({
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => c.data.current?.type !== "list"),
    });
  }, []);

  const visibleColumns = (state: BoardState): Columns => {
    const next: Columns = {};
    for (const [listId, cards] of cardsByList(state)) {
      next[listId] = cards.filter((c) => matchesFilters(c, filters)).map((c) => c.id);
    }
    return next;
  };

  const onDragStart = ({ active: dragged }: DragStartEvent) => {
    const type = dragged.data.current?.type === "list" ? "list" : "card";
    setActive({ type, id: String(dragged.id) });
    lastOverId.current = null;
    if (type === "card") updateColumns(visibleColumns(store.getState()));
  };

  const onDragOver = ({ active: dragged, over }: DragOverEvent) => {
    const cols = columnsRef.current;
    if (!cols || !over || dragged.data.current?.type === "list") return;
    const from = containerOf(cols, dragged.id);
    const to = containerOf(cols, over.id);
    if (!from || !to || from === to) return;

    // Move the card into the new list, just above the card under the pointer (or at the end).
    const id = String(dragged.id);
    const target = cols[to];
    const overIndex = target.indexOf(String(over.id));
    const isBelow =
      over.rect && dragged.rect.current.translated
        ? dragged.rect.current.translated.top > over.rect.top + over.rect.height / 2
        : false;
    const index = overIndex >= 0 ? overIndex + (isBelow ? 1 : 0) : target.length;
    updateColumns({
      ...cols,
      [from]: cols[from].filter((cardId) => cardId !== id),
      [to]: [...target.slice(0, index), id, ...target.slice(index)],
    });
  };

  const finish = () => {
    setActive(null);
    updateColumns(null);
    lastOverId.current = null;
  };

  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    const id = String(dragged.id);
    const state = store.getState();

    if (dragged.data.current?.type === "list") {
      if (over && over.id !== dragged.id) {
        const ids = orderedLists(state).map((l) => l.id);
        const moved = arrayMove(ids, ids.indexOf(id), ids.indexOf(String(over.id)));
        dispatch({ type: "moveList", input: { listId: id, afterListId: neighbourAbove(moved, id) } });
      }
      return finish();
    }

    const cols = columnsRef.current;
    const listId = cols ? containerOf(cols, id) : null;
    if (!cols || !listId || !over) return finish();

    let ids = cols[listId];
    const overIndex = ids.indexOf(String(over.id));
    if (overIndex >= 0) ids = arrayMove(ids, ids.indexOf(id), overIndex);

    const card = state.cards[id];
    const afterCardId = neighbourAbove(ids, id);
    const unchanged = card && card.listId === listId && visibleColumns(state)[listId].indexOf(id) === ids.indexOf(id);
    if (card && !unchanged) dispatch({ type: "moveCard", input: { cardId: id, toListId: listId, afterCardId } });
    finish();
  };

  const announcements = useAnnouncements((cardId) => containerOf(columnsRef.current ?? {}, cardId));
  const activeCard = useBoard((s) => (active?.type === "card" ? s.cards[active.id] : undefined));
  const activeList = useBoard((s) => (active?.type === "list" ? s.lists[active.id] : undefined));
  const overlayLabels = useBoard(
    (s) => activeCard?.labelIds.flatMap((labelId) => s.labels[labelId] ?? []) ?? [],
    shallowEqual,
  );
  const overlayAssignees = useBoard(
    (s) => s.members.filter((m) => activeCard?.assigneeIds.includes(m.id)),
    shallowEqual,
  );
  const overlayCount = useBoard((s) =>
    activeList ? Object.values(s.cards).filter((c) => c.listId === activeList.id).length : 0,
  );

  return (
    <DndContext
      // A stable id, so the server and the browser render the same accessibility attributes.
      id={dndId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      // Lists change height as cards move in, so measure droppables continuously while dragging.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={finish}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To pick up a card or list, press Space. Use the arrow keys to move it, Space again to drop it, or Escape to cancel.",
        },
      }}
    >
      <div
        ref={scrollerRef}
        className="scrollbar-thin relative min-h-0 flex-1 snap-x snap-proximity scroll-px-4 overflow-x-auto overflow-y-hidden sm:scroll-px-6"
      >
        <div
          ref={contentRef}
          {...cursorHandlers}
          className="relative flex h-full w-max items-start gap-3 px-4 pt-1 pb-4 sm:px-6"
        >
          <SortableContext items={lists.map((l) => l.id)} strategy={horizontalListSortingStrategy}>
            {lists.map((list) => (
              <ListColumn key={list.id} list={list} overrideIds={columns?.[list.id]} />
            ))}
          </SortableContext>
          {canEdit ? <ListComposer boardId={boardId} hasLists={lists.length > 0} /> : null}
          <LiveCursors />
        </div>
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
        {activeCard ? (
          <div className="w-[256px]">
            <CardTile card={activeCard} labels={overlayLabels} assignees={overlayAssignees} overlay />
          </div>
        ) : activeList ? (
          <div className="flex w-[272px] rotate-[1.5deg] items-center gap-2 rounded-xl border border-(--list-border) bg-(--list-bg) px-3.5 py-3 shadow-lift backdrop-blur">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{activeList.title}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{overlayCount}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

/** Screen-reader messages while dragging, using card and list names instead of ids. */
function useAnnouncements(listOf: (cardId: UniqueIdentifier) => string | null): Announcements {
  const { store } = useBoardContext();
  const name = (id: UniqueIdentifier) => {
    const state = store.getState();
    const key = String(id).replace(BODY_PREFIX, "");
    return state.cards[key]?.title ?? state.lists[key]?.title ?? "item";
  };
  return {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
    onDragOver: ({ active, over }) => {
      if (!over) return `${name(active.id)} is no longer over a drop area.`;
      // A card counts as being over itself once it has settled in a list, so name the list instead.
      const listId = over.id === active.id ? listOf(active.id) : null;
      return listId ? `${name(active.id)} is in ${name(listId)}.` : `${name(active.id)} is over ${name(over.id)}.`;
    },
    onDragEnd: ({ active, over }) =>
      over && over.id !== active.id
        ? `${name(active.id)} was dropped near ${name(over.id)}.`
        : `${name(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };
}

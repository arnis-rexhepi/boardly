"use client";

import {
  DndContext,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { CursorFlag } from "@/components/shared/cursor-flag";
import { cn } from "@/lib/utils";

const LISTS = ["To do", "Doing", "Done"];
const PEOPLE = ["You", "Jane"] as const;
type Person = (typeof PEOPLE)[number];
type DemoCard = { id: string; title: string; list: number };
/** The card being moved, who is moving it, and how far it has been dragged so far. */
type Move = { id: string; by: Person; drag?: { x: number; y: number } };

const START: DemoCard[] = [
  { id: "venue", title: "Book the venue", list: 0 },
  { id: "poster", title: "Design the poster", list: 0 },
  { id: "cake", title: "Order the cake", list: 0 },
  { id: "invite", title: "Write the invite", list: 1 },
  { id: "date", title: "Pick a date", list: 2 },
];

// A short opening that shows the idea, then it's the visitor's turn. Under five
// seconds in all, so it needs no pause button.
const OPENING: { at: number; id: string; to: number; by: Person }[] = [
  { at: 700, id: "poster", to: 1, by: "You" },
  { at: 2100, id: "venue", to: 1, by: "Jane" },
  { at: 3500, id: "poster", to: 2, by: "Jane" },
];

const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Two people's screens showing one board. Move a card on either and it moves on both. */
export function TwoScreens() {
  const root = useRef<HTMLDivElement>(null);
  const oldPlaces = useRef(new Map<string, DOMRect>());
  const opening = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [cards, setCards] = useState(START);
  const [move, setMove] = useState<Move | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const cardElements = () => [...root.current!.querySelectorAll<HTMLElement>("[data-card]")];

  const place = (id: string, list: number, by: Person) => {
    // Remember where the cards are now, so they can glide from there to their new places.
    oldPlaces.current = new Map(cardElements().map((el) => [el.dataset.card!, el.getBoundingClientRect()]));
    setMove({ id, by });
    setCards((now) => {
      const card = now.find((c) => c.id === id)!;
      return card.list === list ? [...now] : [...now.filter((c) => c !== card), { ...card, list }];
    });
  };

  const takeOver = () => opening.current.forEach(clearTimeout);

  const placeByHand = (card: DemoCard, list: number, by: Person) => {
    takeOver();
    place(card.id, list, by);
    setAnnouncement(`${card.title} is now in ${LISTS[list]} on both screens.`);
  };

  useLayoutEffect(() => {
    if (prefersStill()) return;
    for (const el of cardElements()) {
      const from = oldPlaces.current.get(el.dataset.card!);
      if (!from) continue;
      const to = el.getBoundingClientRect();
      el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }], {
        duration: 650,
        easing: "cubic-bezier(0.3, 0, 0.1, 1)",
      });
    }
  }, [cards]);

  // Let go of the card shortly after it lands.
  useEffect(() => {
    if (!move || move.drag) return;
    const timer = setTimeout(() => setMove(null), 1200);
    return () => clearTimeout(timer);
  }, [move]);

  const playStep = useEffectEvent(place);
  useEffect(() => {
    if (prefersStill()) return;
    // Wait until the screens are in view; on a phone they start below the fold.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        opening.current = OPENING.map((step) => setTimeout(() => playStep(step.id, step.to, step.by), step.at));
      },
      { threshold: 0.3 },
    );
    observer.observe(root.current!);
    return () => {
      observer.disconnect();
      opening.current.forEach(clearTimeout);
    };
  }, []);

  return (
    <div ref={root} className="grid gap-4 md:grid-cols-2 md:gap-6">
      {PEOPLE.map((person) => (
        <Screen
          key={person}
          person={person}
          cards={cards}
          move={move}
          onDrag={(next) => {
            takeOver();
            setMove(next);
          }}
          onPlace={(card, list) => placeByHand(card, list, person)}
        />
      ))}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

type ScreenProps = {
  person: Person;
  cards: DemoCard[];
  move: Move | null;
  onDrag: (move: Move | null) => void;
  onPlace: (card: DemoCard, list: number) => void;
};

/** One person's view of the board. */
function Screen({ person, cards, move, onDrag, onPlace }: ScreenProps) {
  const sensors = useSensors(
    // A small distance keeps plain clicks working, and a short press keeps the page scrollable on touch screens.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  );
  const name = person === "You" ? "Your screen" : `${person}'s screen`;

  return (
    <div role="group" aria-label={name} className="rounded-3xl bg-background p-3 text-foreground sm:p-4">
      <p className="mb-2.5 px-1.5 text-sm font-medium text-muted-foreground">{name}</p>
      <DndContext
        id={person}
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragMove={({ active, delta }) => onDrag({ id: String(active.id), by: person, drag: { x: delta.x, y: delta.y } })}
        onDragCancel={() => onDrag(null)}
        onDragEnd={({ active, over }) => {
          const card = cards.find((c) => c.id === active.id)!;
          onPlace(card, over ? Number(over.id) : card.list);
        }}
      >
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {LISTS.map((title, list) => (
            <DemoList key={title} title={title} list={list}>
              {cards
                .filter((card) => card.list === list)
                .map((card) => (
                  <DemoCardButton
                    key={card.id}
                    card={card}
                    place={`${person} ${card.id}`}
                    move={move?.id === card.id ? move : null}
                    onPress={() => onPlace(card, (card.list + 1) % LISTS.length)}
                  />
                ))}
            </DemoList>
          ))}
        </div>
      </DndContext>
    </div>
  );
}

function DemoList({ title, list, children }: { title: string; list: number; children: React.ReactNode }) {
  const { setNodeRef } = useDroppable({ id: list });
  return (
    <div ref={setNodeRef} className="min-h-56 min-w-0 rounded-2xl bg-secondary p-1.5 sm:p-2">
      <p className="px-1.5 pt-0.5 pb-2 text-sm font-medium">{title}</p>
      <div className="space-y-1.5 sm:space-y-2">{children}</div>
    </div>
  );
}

type DemoCardButtonProps = { card: DemoCard; place: string; move: Move | null; onPress: () => void };

/** A card you can drag anywhere, or press to send to the next list. */
function DemoCardButton({ card, place, move, onPress }: DemoCardButtonProps) {
  const { setNodeRef, listeners } = useDraggable({ id: card.id });
  const next = LISTS[(card.list + 1) % LISTS.length];
  return (
    <button
      ref={setNodeRef}
      type="button"
      data-card={place}
      aria-label={`${card.title}, in ${LISTS[card.list]}. Move to ${next}.`}
      onClick={onPress}
      {...listeners}
      className={cn(
        "relative block min-h-12 w-full cursor-grab touch-manipulation rounded-xl bg-card px-2.5 py-2 text-left text-[13px] leading-tight font-medium outline-none select-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:text-sm",
        move && "z-10 ring-2 ring-pink",
        move?.drag && "cursor-grabbing",
      )}
      style={move?.drag ? { transform: `translate(${move.drag.x}px, ${move.drag.y}px) rotate(3deg)` } : undefined}
    >
      {card.title}
      {move ? (
        <span className="absolute top-3/4 left-3/4">
          <CursorFlag name={move.by} color="var(--color-pink)" textColor="var(--color-pine)" />
        </span>
      ) : null}
    </button>
  );
}

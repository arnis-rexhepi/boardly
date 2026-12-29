import { cn } from "@/lib/utils";

type MiniCard = { title: string; labels?: string[]; due?: string; people?: string[]; editing?: { name: string; color: string } };

const COLUMNS: { title: string; cards: MiniCard[] }[] = [
  {
    title: "To do",
    cards: [
      { title: "Interview notes for the payments team", labels: ["purple"], people: ["#7c6ad6"] },
      { title: "Q3 roadmap review", labels: ["sky", "yellow"], due: "Jun 14" },
      { title: "Update onboarding emails" },
    ],
  },
  {
    title: "In progress",
    cards: [
      {
        title: "Offline sync for the mobile web app",
        labels: ["green"],
        people: ["#2f9e83", "#d9822b"],
        editing: { name: "Maya", color: "#2f9e83" },
      },
      { title: "Accessibility pass on drag and drop", labels: ["red"], due: "Today" },
    ],
  },
  {
    title: "Done",
    cards: [
      { title: "Public share links", labels: ["green"], people: ["#3b82c4"] },
      { title: "Weekly digest email" },
    ],
  },
];

/** A small, static picture of a board for the landing and sign-in pages. Built from real markup, not an image. */
export function MiniBoard({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("relative flex gap-3 select-none", className)}>
      {COLUMNS.map((column) => (
        <div
          key={column.title}
          className="flex w-56 shrink-0 flex-col gap-2 rounded-xl border border-(--list-border) bg-(--list-bg) p-2 shadow-[0_1px_0_oklch(0_0_0/0.03)] backdrop-blur"
        >
          <div className="flex items-center justify-between px-1.5 pt-0.5">
            <span className="text-[13px] font-semibold">{column.title}</span>
            <span className="text-[11px] text-muted-foreground tabular-nums">{column.cards.length}</span>
          </div>
          {column.cards.map((card) => (
            <div
              key={card.title}
              className="relative rounded-lg border border-black/[0.06] bg-card px-2.5 py-2 shadow-card dark:border-white/[0.06]"
              style={card.editing ? { boxShadow: `0 0 0 2px ${card.editing.color}` } : undefined}
            >
              {card.labels ? (
                <div className="mb-1.5 flex gap-1">
                  {card.labels.map((color) => (
                    <span key={color} data-color={color} className="swatch h-1.5 w-7 rounded-full" />
                  ))}
                </div>
              ) : null}
              <p className="text-[12.5px] leading-snug font-medium">{card.title}</p>
              {card.due || card.people ? (
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                  {card.due ? (
                    <span className={cn("rounded px-1", card.due === "Today" && "bg-warning/25 font-medium text-foreground")}>
                      {card.due}
                    </span>
                  ) : null}
                  {card.people ? (
                    <span className="ml-auto flex -space-x-1">
                      {card.people.map((color) => (
                        <span key={color} className="size-4 rounded-full ring-2 ring-card" style={{ backgroundColor: color }} />
                      ))}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {card.editing ? (
                <span
                  className="absolute -top-2 right-2 rounded-full px-1.5 py-px text-[10px] font-semibold text-white"
                  style={{ backgroundColor: card.editing.color }}
                >
                  {card.editing.name} is editing
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ))}

      {/* Someone else's cursor, mid-drag. */}
      <div className="absolute top-[58%] left-[44%]">
        <svg width="16" height="18" viewBox="0 0 16 18" fill="none" className="drop-shadow-sm">
          <path d="M1 1L15 8.2L8.4 9.6L5.4 16.4L1 1Z" fill="#d9822b" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        <span className="absolute top-4 left-3 rounded-full bg-[#d9822b] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm">
          Jonas
        </span>
      </div>
    </div>
  );
}

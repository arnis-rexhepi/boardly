import { cn } from "@/lib/utils";

/** A tiny picture of a board: its color and its lists, each as full as it really is. */
export function BoardMiniature({
  background,
  cardsPerList,
  className,
}: {
  background: string;
  cardsPerList: number[];
  className?: string;
}) {
  return (
    <div
      data-bg={background}
      aria-hidden
      className={cn("board-bg flex items-start gap-2 overflow-hidden rounded-2xl p-3.5 inset-ring-border dark:inset-ring", className)}
    >
      {/* More lists and cards than this wouldn't be visible. */}
      {cardsPerList.slice(0, 7).map((count, list) => (
        <span key={list} className="min-h-12 max-w-20 min-w-0 flex-1 space-y-1.5 rounded-md bg-list p-1.5">
          {Array.from({ length: Math.min(count, 6) }, (_, card) => (
            <span key={card} className="block h-4.5 rounded-[5px] bg-white dark:bg-white/20" />
          ))}
        </span>
      ))}
    </div>
  );
}

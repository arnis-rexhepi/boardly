import type { ReactNode } from "react";

export type TopBarSides = { start: ReactNode; end: ReactNode };

/**
 * The pine bar at the top of every page. What goes in the middle (a board's name and tools)
 * moves to a second row on small screens.
 */
export function TopBar({ start, end, children }: TopBarSides & { children?: ReactNode }) {
  return (
    <header className="dark sticky top-0 z-40 flex shrink-0 flex-wrap items-center gap-x-1.5 bg-pine px-3 text-foreground sm:px-5">
      <div className="flex h-14 min-w-0 flex-1 items-center gap-1.5 lg:flex-none">{start}</div>
      {children ? (
        <div className="order-last flex w-full min-w-0 items-center gap-2 pb-2.5 lg:order-none lg:w-auto lg:flex-1 lg:pb-0">{children}</div>
      ) : null}
      <div className="ml-auto flex h-14 items-center gap-1">{end}</div>
    </header>
  );
}

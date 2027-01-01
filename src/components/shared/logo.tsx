import Link from "next/link";
import { cn } from "@/lib/utils";

/** The Boardly mark: two cards, the front one being moved. Its colors follow light and dark mode. */
function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("size-7", className)}>
      <rect width="48" height="48" rx="15" className="fill-primary" />
      <rect x="9" y="11" width="19" height="25" rx="5" className="fill-primary-foreground" />
      <rect
        x="21"
        y="15"
        width="19"
        height="21"
        rx="5"
        transform="rotate(9 30 25)"
        strokeWidth="2.5"
        className="fill-pink stroke-primary dark:fill-white"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-xl font-bold tracking-tight">Boardly</span>
    </span>
  );
}

/** The logo as a link home. `compact` shows only the mark, for the bar at the top. */
export function LogoLink({ href = "/", compact = false }: { href?: "/" | "/app"; compact?: boolean }) {
  return (
    <Link
      href={href}
      className={cn("w-fit rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring", compact && "p-1")}
      aria-label="Boardly home"
    >
      {compact ? <LogoMark /> : <Logo />}
    </Link>
  );
}

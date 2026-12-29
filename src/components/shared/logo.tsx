import { cn } from "@/lib/utils";

/** The Boardly mark: three columns of a board, the middle one in the brand color. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-6", className)}>
      <rect x="1" y="1" width="22" height="22" rx="6.5" className="fill-foreground" />
      <rect x="5.5" y="5.5" width="3.6" height="13" rx="1.3" className="fill-background" />
      <rect x="10.2" y="5.5" width="3.6" height="7.5" rx="1.3" className="fill-brand" />
      <rect x="14.9" y="5.5" width="3.6" height="10.5" rx="1.3" className="fill-background" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">Boardly</span>
    </span>
  );
}

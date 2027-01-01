"use client";

import { cn } from "@/lib/utils";

/** How a swatch looks. The actual colors live in globals.css, under `data-<kind>`. */
const SWATCHES = {
  bg: "board-bg h-9 min-w-9 rounded-md ring-1 ring-black/10",
  color: "swatch h-7 rounded-md",
  note: "size-6 rounded-full bg-(--note) ring-1 ring-black/10",
};

/** Swatches to pick one color from: a board background, a label or cover color, or a note color. */
export function ColorPicker<T extends string>({
  label,
  kind,
  colors,
  value,
  onChange,
  className,
}: {
  label: string;
  kind: keyof typeof SWATCHES;
  colors: readonly T[];
  value: string | null;
  onChange: (color: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          {...{ [`data-${kind}`]: color }}
          aria-label={color}
          aria-pressed={color === value}
          onClick={() => onChange(color)}
          className={cn(
            SWATCHES[kind],
            "outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
            color === value && "outline-2 outline-foreground",
          )}
        />
      ))}
    </div>
  );
}

"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Text that turns into an input when clicked. Saves on Enter or when left, cancels on Escape. */
export function EditableText({
  value,
  label,
  editable,
  onSave,
  maxLength,
  className,
  multiline = false,
}: {
  value: string;
  /** What the text is, for screen readers ("Card title"). */
  label: string;
  editable: boolean;
  onSave: (value: string) => unknown;
  maxLength: number;
  className?: string;
  multiline?: boolean;
}) {
  // The text being typed, or null while it is only shown.
  const [draft, setDraft] = useState<string | null>(null);

  if (!editable) return <span className={cn("min-w-0 break-words", className)}>{value}</span>;

  if (draft === null) {
    return (
      <button
        type="button"
        title="Click to rename"
        onClick={() => setDraft(value)}
        // Lists are dragged with these keys, and this button can sit in a list's header.
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.stopPropagation()}
        className={cn(
          "min-w-0 cursor-text rounded-md text-left break-words outline-none hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        {value}
      </button>
    );
  }

  const save = () => {
    setDraft(null);
    const next = draft.trim();
    if (next && next !== value) onSave(next);
  };

  const Field = multiline ? "textarea" : "input";
  return (
    <Field
      autoFocus
      value={draft}
      maxLength={maxLength}
      aria-label={label}
      rows={multiline ? 2 : undefined}
      onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value)}
      onFocus={(e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => e.target.select()}
      onBlur={save}
      // Selecting text with the mouse must not drag the list this may sit in.
      onMouseDown={(e: React.MouseEvent) => e.stopPropagation()}
      onTouchStart={(e: React.TouchEvent) => e.stopPropagation()}
      onKeyDown={(e: React.KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          save();
        }
        if (e.key === "Escape") setDraft(null);
      }}
      className={cn(
        "w-full min-w-0 resize-none rounded-md bg-foreground/5 ring-1 ring-foreground/20 outline-none focus:ring-2 focus:ring-ring",
        className,
      )}
    />
  );
}

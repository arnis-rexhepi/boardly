"use client";

import { useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { isTyping } from "@/lib/is-typing";
import { useBoardContext } from "./board-provider";

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["⌘", "Z"], label: "Undo your last change" },
  { keys: ["⇧", "⌘", "Z"], label: "Redo" },
  { keys: ["⌘", "K"], label: "Search cards and boards" },
  { keys: ["F"], label: "Open filters" },
  { keys: ["Space"], label: "Pick up or drop the focused card or list" },
  { keys: ["←", "→", "↑", "↓"], label: "Move a picked-up card or list" },
  { keys: ["Enter"], label: "Open the focused card" },
  { keys: ["Esc"], label: "Close the card or cancel a drag" },
  { keys: ["?"], label: "Show this list" },
];

/** Board keyboard shortcuts, plus the dialog that lists them. */
export function BoardShortcuts({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { undo, redo, isPublic } = useBoardContext();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const mod = event.metaKey || event.ctrlKey;

      const key = event.key.toLowerCase();

      if (mod && (key === "z" || key === "y") && !isPublic) {
        event.preventDefault();
        if (key === "y" || event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod || event.altKey) return;
      if (event.key === "?") {
        event.preventDefault();
        onOpenChange(true);
      }
      if (event.key === "f") {
        const trigger = document.querySelector<HTMLButtonElement>('[aria-label^="Filters"]');
        if (trigger) {
          event.preventDefault();
          trigger.click();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, isPublic, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Work faster without reaching for the mouse.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y">
          {SHORTCUTS.map((shortcut) => (
            <li key={shortcut.label} className="flex items-center justify-between gap-4 py-2 text-sm">
              <span>{shortcut.label}</span>
              <KbdGroup>
                {shortcut.keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </KbdGroup>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

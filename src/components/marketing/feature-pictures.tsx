import { CloudOffIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Small pictures of the real app for the home page. They are decoration: the text next to them says the same.

/** Someone's text cursor inside a shared description. */
function Caret({ name, className }: { name: string; className: string }) {
  return (
    <span className={cn("relative mx-px inline-block h-[1.1em] w-0.5 align-text-bottom", className)}>
      <span className={cn("absolute bottom-full left-0 rounded-md rounded-bl-none px-1.5 py-0.5 text-xs leading-none font-bold whitespace-nowrap", className)}>
        {name}
      </span>
    </span>
  );
}

/** Two people typing in one card description. */
export function WriteTogetherPicture() {
  return (
    <div aria-hidden className="rounded-3xl bg-card p-6 sm:p-8">
      <p className="text-xl font-bold">Launch party</p>
      <p className="mt-6 text-lg leading-[2.1]">
        Doors open at seven. Jane brings the speakers
        <Caret name="Jane" className="bg-pink text-pine" /> and John picks up the cake
        <Caret name="John" className="bg-foreground text-background" />
      </p>
    </div>
  );
}

/** A card moved without a connection, waiting to be saved. */
export function OfflinePicture() {
  return (
    <div aria-hidden className="space-y-2.5 text-foreground">
      {["Call the printer", "Send the invites"].map((title) => (
        <p key={title} className="rounded-xl bg-card px-4 py-3 font-medium">
          {title}
        </p>
      ))}
      <p className="flex w-fit items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background">
        <CloudOffIcon className="size-4" />
        2 changes will sync when you&apos;re back
      </p>
    </div>
  );
}

/** A sticky note on its way to becoming a card. */
export function NoteToCardPicture() {
  return (
    <div aria-hidden className="flex items-center gap-3 text-pine">
      <p data-note="yellow" className="flex aspect-square w-32 -rotate-3 items-center rounded-md bg-(--note) p-3 leading-tight font-medium">
        Free cake for the first 50?
      </p>
      <svg viewBox="0 0 40 16" className="w-10 shrink-0 fill-none stroke-current" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 9C12 3 24 3 36 8M29 3l7 5-7 5" />
      </svg>
      <p className="flex-1 rounded-xl bg-white px-4 py-3 leading-tight font-medium">Order 50 slices of cake</p>
    </div>
  );
}

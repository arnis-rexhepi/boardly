import type { ReactNode } from "react";
import { LogoLink } from "@/components/shared/logo";

/** A full page with one short message, used when there is nothing else to show. */
export function MessageScreen({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="dark flex min-h-dvh flex-col bg-pine px-5 text-foreground sm:px-8">
      <header className="flex h-20 shrink-0 items-center">
        <LogoLink />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center pt-4 pb-24 text-center">
        <MissingCard />
        <h1 className="mt-10 text-4xl leading-tight font-bold text-balance sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-md text-lg text-pretty text-white/80">{text}</p>
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}

/** A list with a gap where a card should be. */
function MissingCard() {
  return (
    <div aria-hidden className="w-56 space-y-2 rounded-3xl bg-white/8 p-2.5">
      <div className="h-12 rounded-2xl bg-white/12" />
      <div className="h-16 rotate-3 rounded-2xl border-2 border-dashed border-pink" />
      <div className="h-12 rounded-2xl bg-white/12" />
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shared/logo";

/** A full page with one short message, used when there is nothing else to show. */
export function MessageScreen({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-6 py-6 sm:px-10">
      <Link
        href="/"
        className="w-fit rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Boardly home"
      >
        <Logo />
      </Link>
      <main className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-pretty text-muted-foreground">{text}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>
      </main>
    </div>
  );
}

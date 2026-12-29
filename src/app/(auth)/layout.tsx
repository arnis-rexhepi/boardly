import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { MiniBoard } from "@/components/marketing/mini-board";

/** Sign-in and sign-up frame: the form on one side, a quiet product preview on the other. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <Link href="/" className="w-fit rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Boardly home">
          <Logo />
        </Link>
        <main className="flex flex-1 items-center justify-center py-10">{children}</main>
      </div>
      <aside data-bg="jade" className="board-bg relative hidden overflow-hidden border-l lg:flex lg:flex-col lg:justify-center lg:px-14">
        <div className="max-w-lg">
          <p className="text-sm font-semibold text-brand">Real-time by default</p>
          <h2 className="mt-2 text-3xl leading-tight font-semibold tracking-tight text-balance">
            Move a card and your whole team sees it move.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-foreground/70">
            Live cursors, presence on every card and descriptions you can write together. No refresh button required.
          </p>
        </div>
        <MiniBoard className="mt-10 -mr-24" />
      </aside>
    </div>
  );
}

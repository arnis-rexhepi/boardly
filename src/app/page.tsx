import { auth } from "@clerk/nextjs/server";
import {
  ArrowRightIcon,
  BellIcon,
  CloudOffIcon,
  GlobeIcon,
  KeyboardIcon,
  MousePointer2Icon,
  PenLineIcon,
  ShieldCheckIcon,
  StickyNoteIcon,
} from "lucide-react";
import Link from "next/link";
import { MiniBoard } from "@/components/marketing/mini-board";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { SIGN_IN_URL, SIGN_UP_URL } from "@/lib/routes";

const FEATURES = [
  {
    icon: MousePointer2Icon,
    title: "Everyone, live",
    text: "Cards move on every screen the moment someone drops them. See who's here, where their cursor is and which card they're in.",
  },
  {
    icon: PenLineIcon,
    title: "Write together",
    text: "Card descriptions are shared documents. Two people can type in the same paragraph without overwriting each other.",
  },
  {
    icon: CloudOffIcon,
    title: "Keeps working offline",
    text: "Lost Wi-Fi on the train? Keep moving cards. Changes wait in line and sync, in order, when you're back.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Roles that mean something",
    text: "Admins, members and view-only guests. Every change is checked on the server, never just hidden in the UI.",
  },
  {
    icon: BellIcon,
    title: "The right nudge",
    text: "@mentions, assignments and due dates reach you in the app and by email. Nothing else does.",
  },
  {
    icon: StickyNoteIcon,
    title: "A whiteboard next door",
    text: "Brainstorm with sticky notes on a shared canvas, then turn the good ones into cards.",
  },
];

/** The public home page. */
export default async function Home() {
  const { userId } = await auth();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Boardly home">
            <Logo />
          </Link>
          <nav className="ml-auto flex items-center gap-1.5">
            {userId ? (
              <Button asChild size="sm">
                <Link href="/app">
                  Open Boardly <ArrowRightIcon />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href={SIGN_IN_URL}>Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href={SIGN_UP_URL}>Get started</Link>
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-4 pt-16 pb-10 sm:px-6 sm:pt-24">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              <span className="size-1.5 rounded-full bg-brand" />
              Real-time Kanban for small teams
            </p>
            <h1 className="mt-5 text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-[3.4rem]">
              The board your team moves together.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">
              Boardly is a shared Kanban board where every change shows up for everyone, instantly. Plan sprints, run a content
              calendar or a hiring pipeline, without ever hitting refresh.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href={userId ? "/app" : SIGN_UP_URL}>
                  {userId ? "Go to your boards" : "Create a free board"} <ArrowRightIcon />
                </Link>
              </Button>
              <span className="text-sm text-muted-foreground">Templates for sprints, content and hiring included.</span>
            </div>
          </div>
        </section>

        <section aria-label="Product preview" className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div data-bg="slate" className="board-bg overflow-hidden rounded-2xl border p-5 shadow-lift sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className="text-base font-semibold tracking-tight">Product sprint 14</span>
              <span className="ml-auto flex -space-x-1.5">
                {["#2f9e83", "#d9822b", "#3b82c4", "#7c6ad6"].map((color) => (
                  <span key={color} className="size-6 rounded-full ring-2 ring-background" style={{ backgroundColor: color }} />
                ))}
              </span>
            </div>
            <div className="overflow-hidden">
              <MiniBoard />
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6">
          <h2 className="max-w-lg text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            Small details that make a shared board feel calm.
          </h2>
          <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <span className="flex size-9 items-center justify-center rounded-lg border bg-card shadow-card">
                  <Icon className="size-4.5 text-brand" />
                </span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
            <div className="flex gap-3">
              <KeyboardIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <p className="text-sm leading-relaxed">
                <span className="font-semibold">Keyboard first.</span>{" "}
                <span className="text-muted-foreground">Pick up and move cards with the keyboard, undo with ⌘Z, search with ⌘K.</span>
              </p>
            </div>
            <div className="flex gap-3">
              <GlobeIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <p className="text-sm leading-relaxed">
                <span className="font-semibold">Share a read-only link.</span>{" "}
                <span className="text-muted-foreground">Show clients your roadmap without giving them an account.</span>
              </p>
            </div>
            <div className="flex gap-3">
              <MousePointer2Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <p className="text-sm leading-relaxed">
                <span className="font-semibold">Works on your phone.</span>{" "}
                <span className="text-muted-foreground">Press and hold a card to drag it. Lists scroll like they should.</span>
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-24 text-center sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Bring your team to the board.</h2>
          <p className="mx-auto mt-3 max-w-md text-muted-foreground">Create a workspace, invite people by email and start from a template.</p>
          <Button asChild size="lg" className="mt-7">
            <Link href={userId ? "/app" : SIGN_UP_URL}>
              {userId ? "Go to your boards" : "Get started free"} <ArrowRightIcon />
            </Link>
          </Button>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <Logo className="text-foreground" />
          <span className="ml-auto">Made with Next.js, Liveblocks and Postgres.</span>
        </div>
      </footer>
    </div>
  );
}

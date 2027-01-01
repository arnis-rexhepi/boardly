import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { NoteToCardPicture, OfflinePicture, WriteTogetherPicture } from "@/components/marketing/feature-pictures";
import { TwoScreens } from "@/components/marketing/two-screens";
import { Logo, LogoLink } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { EXAMPLE_BOARD_URL, SIGN_IN_URL, SIGN_UP_URL } from "@/lib/routes";

const MORE = [
  ["Keyboard", "Pick up and move cards without a mouse, undo with ⌘Z, search with ⌘K."],
  ["Phones", "Press and hold a card to drag it. A quick swipe still scrolls."],
  ["Roles", "Decide who can edit and who can only look."],
  ["Reminders", "Mentions, assignments and due dates reach you in the app and by email."],
  ["Share links", "Show a board to anyone, without giving them an account."],
  ["Claude Code", "Ask it to find, add or move cards for you."],
];

/** The public home page. */
export default async function Home() {
  const { userId } = await auth();
  const start = userId ? { href: "/app" as const, label: "Go to your boards" } : { href: SIGN_UP_URL, label: "Create a free board" };

  return (
    <div className="flex min-h-dvh flex-col">
      {/* On pine, the dark mode colors fit: light text and a pink button. */}
      <header className="bg-pine px-5 sm:px-8">
        <div className="dark mx-auto flex h-20 max-w-6xl items-center justify-between text-foreground">
          <LogoLink />
          {userId ? null : (
            <Button asChild variant="ghost" className="-mr-2.5 text-base hover:bg-white/10">
              <Link href={SIGN_IN_URL}>Sign in</Link>
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-pine px-5 pb-12 sm:px-8 sm:pb-16">
          <div className="dark mx-auto grid max-w-6xl items-end gap-x-12 gap-y-6 pt-10 pb-10 sm:pt-16 sm:pb-14 text-foreground lg:grid-cols-[1.5fr_1fr]">
            <h1 className="text-[min(2.75rem,11.8vw)] leading-[0.98] font-bold tracking-tight sm:text-7xl lg:text-[5.25rem]">
              Move it here.
              <br />
              They see it there.
            </h1>
            <div>
              <p className="max-w-md text-lg leading-snug text-pretty">
                Boardly is a shared board for your team. When someone moves a card, it moves for everyone, right away.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button asChild size="xl">
                  <Link href={start.href}>{start.label}</Link>
                </Button>
                <a href={EXAMPLE_BOARD_URL} className="rounded-md font-medium underline underline-offset-4 outline-none hover:text-pink focus-visible:ring-2 focus-visible:ring-ring">
                  See an example board
                </a>
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-6xl">
            <TwoScreens />
          <p className="mt-5 text-center text-balance text-white">Your turn: drag a card on either screen, or just tap it.</p>
          </div>
        </section>

        <div className="px-5 sm:px-8">
          <div className="mx-auto max-w-6xl">
            <section className="grid items-center gap-8 py-20 sm:py-28 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
              <div>
                <h2 className="text-4xl leading-none font-bold tracking-tight sm:text-5xl">Two people, one sentence.</h2>
                <p className="mt-5 max-w-md text-lg leading-snug text-muted-foreground">
                  Every card has a description you can write together. Type in the same paragraph and nobody&apos;s words get lost.
                </p>
              </div>
              <WriteTogetherPicture />
            </section>

            <section className="grid gap-4 md:grid-cols-2 md:gap-6">
              <div className="flex flex-col justify-between gap-10 rounded-3xl bg-secondary p-6 sm:p-8">
                <div>
                  <h2 className="text-3xl leading-none font-bold tracking-tight">No Wi-Fi? Keep going.</h2>
                  <p className="mt-3 max-w-sm text-lg leading-snug text-muted-foreground">
                    Move cards on the train. Your changes wait in line and save in order when you&apos;re back.
                  </p>
                </div>
                <OfflinePicture />
              </div>
              <div className="flex flex-col justify-between gap-10 rounded-3xl bg-pink p-6 text-pine sm:p-8">
                <div>
                  <h2 className="text-3xl leading-none font-bold tracking-tight">Good ideas start as sticky notes.</h2>
                  <p className="mt-3 max-w-sm text-lg leading-snug">
                    Every board has a whiteboard. When a note is worth doing, turn it into a card.
                  </p>
                </div>
                <NoteToCardPicture />
              </div>
            </section>

            <section className="py-20 sm:py-28">
              <h2 className="text-3xl font-bold tracking-tight">And the everyday things</h2>
              <dl className="mt-6 grid gap-x-12 md:grid-cols-2">
                {MORE.map(([name, text]) => (
                  <div key={name} className="grid gap-x-4 border-t py-4 sm:grid-cols-[8rem_1fr]">
                    <dt className="text-lg leading-snug font-bold">{name}</dt>
                    <dd className="text-lg leading-snug text-muted-foreground">{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </div>
      </main>

      <footer className="bg-pine px-5 sm:px-8">
        <div className="dark mx-auto max-w-6xl text-foreground">
          <div className="flex flex-wrap items-center justify-between gap-6 py-16 sm:py-20">
            <h2 className="text-4xl leading-none font-bold tracking-tight sm:text-5xl">Start with one card.</h2>
            <Button asChild size="xl">
              <Link href={start.href}>{start.label}</Link>
            </Button>
          </div>
          <div className="flex items-center justify-between border-t border-white/15 py-6">
            <Logo />
            <span>Made by Arnis Rexhepi</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

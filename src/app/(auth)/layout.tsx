import { CursorFlag } from "@/components/shared/cursor-flag";
import { LogoLink } from "@/components/shared/logo";

/** The frame for sign-in, sign-up and invites: a board where the form is the card being moved. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col overflow-hidden bg-pine">
      <header className="dark flex h-20 shrink-0 items-center px-5 text-foreground sm:px-8">
        <LogoLink />
      </header>
      <div className="flex justify-center gap-5 px-3 pb-12 sm:pt-[5vh]">
        <FaintList title="To do" cards={["Book the venue", "Order the cake"]} />
        <div className="w-full max-w-[27rem] shrink-0 self-start rounded-[2rem] bg-secondary p-2.5">
          <p aria-hidden className="px-4 pt-1.5 pb-3 font-medium">
            Joining now
          </p>
          <div className="relative rounded-3xl bg-card p-6 ring-2 ring-pink sm:p-8">
            <main className="fill-with-clerk">{children}</main>
            <div aria-hidden className="pointer-events-none absolute right-8 -bottom-2">
              <CursorFlag name="You" color="var(--color-pink)" textColor="var(--color-pine)" />
            </div>
          </div>
          <div className="h-5" />
        </div>
        <FaintList title="Done" cards={["Pick a date", "Write the invite", "Call the printer"]} />
      </div>
    </div>
  );
}

/** A quiet list beside the form, only there to make the page a board. */
function FaintList({ title, cards }: { title: string; cards: string[] }) {
  return (
    <div aria-hidden className="hidden w-72 shrink-0 self-start rounded-[2rem] bg-white/7 p-2.5 pb-24 text-white/80 lg:block">
      <p className="px-4 pt-1.5 pb-3 font-medium">{title}</p>
      <div className="space-y-2.5">
        {cards.map((card) => (
          <p key={card} className="rounded-2xl bg-white/8 px-4 py-3.5 font-medium">
            {card}
          </p>
        ))}
      </div>
    </div>
  );
}

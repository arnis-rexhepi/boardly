import type { ReactNode } from "react";

type PageProps = {
  title: string;
  /** One line under the title, when the title alone isn't enough. */
  text?: ReactNode;
  /** The page's main button. */
  action?: ReactNode;
  /** Links to the sibling pages, shown under the title. */
  tabs?: ReactNode;
  children: ReactNode;
};

/** The frame of a signed-in page: a pine top with the title and main button, and the content below. */
export function Page({ title, text, action, tabs, children }: PageProps) {
  return (
    <>
      <div className="bg-pine px-4 sm:px-6">
        <div className="dark text-foreground">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 pt-6 pb-5 sm:pt-10">
            <div>
              <h1 className="text-4xl leading-none font-bold tracking-tight sm:text-5xl">{title}</h1>
              {text ? <p className="mt-3 max-w-xl text-white/80">{text}</p> : null}
            </div>
            {action}
          </div>
          {tabs}
        </div>
      </div>
      <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </>
  );
}

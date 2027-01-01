"use client";

import "./globals.css";

/** Last resort when the root layout itself fails, so it can't rely on the app's providers. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="dark flex min-h-dvh flex-col items-center justify-center bg-pine px-6 text-center">
        <title>Something went wrong · Boardly</title>
        <h1 className="text-4xl font-bold">Something went wrong</h1>
        <p className="mt-4 text-lg text-white/80">Boardly didn&apos;t load. Please try again.</p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-8 rounded-2xl bg-primary px-5 py-3 text-lg font-bold text-primary-foreground"
        >
          Try again
        </button>
      </body>
    </html>
  );
}

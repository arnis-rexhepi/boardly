"use client";

import "./globals.css";

/** Last resort when the root layout itself fails, so it can't rely on the app's providers. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <title>Something went wrong · Boardly</title>
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-muted-foreground">Boardly didn&apos;t load. Please try again.</p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-6 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
      </body>
    </html>
  );
}

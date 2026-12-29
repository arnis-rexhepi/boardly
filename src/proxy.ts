import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Makes the Clerk session available to pages, actions and route handlers.
 * It doesn't block anything by itself: each page and action checks access on
 * its own (see src/server/auth.ts), so a missed route can't become a hole.
 */
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};

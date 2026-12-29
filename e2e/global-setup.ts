import { existsSync } from "node:fs";
import { clerkSetup } from "@clerk/testing/playwright";

/** Gets a Clerk testing token, so sign-in in tests isn't blocked by bot protection. */
export default async function globalSetup() {
  // Locally the keys live in .env.local; in CI they come from the environment.
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  await clerkSetup();
}

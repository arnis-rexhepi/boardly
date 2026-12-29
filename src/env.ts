import "server-only";
import { z } from "zod";

// Empty strings in .env files should count as "not set".
const optional = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== "" ? value : undefined));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  CLERK_WEBHOOK_SIGNING_SECRET: optional,
  LIVEBLOCKS_SECRET_KEY: optional,
  LIVEBLOCKS_WEBHOOK_SECRET: optional,
  UPLOADTHING_TOKEN: optional,
  RESEND_API_KEY: optional,
  EMAIL_FROM: z.string().default("Boardly <onboarding@resend.dev>"),
  INNGEST_DEV: optional,
  INNGEST_EVENT_KEY: optional,
});

/** Validated server environment. Throws on startup if something required is missing. */
export const env = schema.parse(process.env);

/** Which optional services are set up. Features degrade gracefully when one is missing. */
export const services = {
  realtime: Boolean(env.LIVEBLOCKS_SECRET_KEY),
  uploads: Boolean(env.UPLOADTHING_TOKEN),
  email: Boolean(env.RESEND_API_KEY),
  jobs: Boolean(env.INNGEST_DEV || env.INNGEST_EVENT_KEY),
};

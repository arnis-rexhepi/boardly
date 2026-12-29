import "server-only";
import { z } from "zod";
import type { ActionResult } from "@/lib/types";

export type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "CONFLICT" | "TOO_MANY";

/** An expected failure that should be shown to the user, not logged as a crash. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "That item") => new AppError("NOT_FOUND", `${what} doesn't exist or you no longer have access.`);
export const forbidden = (message = "You don't have permission to do that.") => new AppError("FORBIDDEN", message);

/**
 * Wraps a server action body so every action answers the same way:
 * `{ ok: true, data }` on success, `{ ok: false, error }` for expected problems.
 * Unexpected errors are logged and turned into a generic message, so internals never leak.
 */
export async function runAction<T>(body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await body() };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, error: error.message, code: error.code };
    if (error instanceof z.ZodError) {
      return { ok: false, error: error.issues[0]?.message ?? "Invalid input", code: "INVALID" };
    }
    console.error("[action] unexpected error", error);
    return { ok: false, error: "Something went wrong. Please try again.", code: "INTERNAL" };
  }
}

/** Parses action input with a zod schema; throws a ZodError that runAction turns into a friendly message. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  return schema.parse(input);
}

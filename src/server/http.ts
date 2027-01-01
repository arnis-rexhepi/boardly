import "server-only";
import { AppError, type ErrorCode } from "./errors";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID: 400,
  CONFLICT: 409,
  TOO_MANY: 429,
};

/**
 * Runs a route handler body and turns expected errors into JSON responses
 * with the right status code. Responses are never cached: they're per user.
 */
export async function jsonRoute<T>(body: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await body(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: error.message }, { status: STATUS[error.code] });
    }
    console.error("[api] unexpected error", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}

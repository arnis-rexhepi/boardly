import { AsyncLocalStorage } from "node:async_hooks";

const actingUser = new AsyncLocalStorage<string>();

/**
 * Runs `fn` on behalf of a person whose AI agent sent the request. Every
 * permission check inside then sees that person, so an agent can never do
 * more than they can. Only call it with an id from a verified access token.
 */
export function runAsUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  return actingUser.run(userId, fn);
}

/** The person an AI agent is acting for, or undefined for normal requests from the app. */
export function actingUserId(): string | undefined {
  return actingUser.getStore();
}

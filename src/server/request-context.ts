import { AsyncLocalStorage } from "node:async_hooks";

type RunInContext = ReturnType<typeof AsyncLocalStorage.snapshot>;

// Weak, so a finished request can be cleaned up.
const contexts = new WeakMap<Request, RunInContext>();

/**
 * Wraps a route handler so its callbacks can get back to the request they belong to.
 * Next.js and Clerk remember "who is asking" in a context that follows the code.
 * UploadThing runs callbacks from different requests in one batch, all with the
 * context of the first one, so without this two people could be mixed up.
 */
export function keepRequestContext<Req extends Request>(handler: (req: Req) => Promise<Response>) {
  return (req: Req): Promise<Response> => {
    contexts.set(req, AsyncLocalStorage.snapshot());
    return handler(req);
  };
}

/** Runs `fn` as part of the request it belongs to. Refuses if that request is unknown. */
export function inRequestContext<T>(req: Request, fn: () => T): T {
  const run = contexts.get(req);
  if (!run) throw new Error("Unknown request. Wrap the route handler in keepRequestContext.");
  return run(fn);
}

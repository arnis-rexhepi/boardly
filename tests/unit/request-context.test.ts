import { AsyncLocalStorage } from "node:async_hooks";
import { createRouteHandler, createUploadthing } from "uploadthing/next";
import { describe, expect, it } from "vitest";
import { inRequestContext, keepRequestContext } from "@/server/request-context";

// Stands in for the way Clerk remembers who is signed in.
const signedIn = new AsyncLocalStorage<string>();

const PEOPLE = Array.from({ length: 20 }, (_, i) => `person-${i}`);
const fakeToken = Buffer.from(JSON.stringify({ apiKey: "sk_test_fake", appId: "fake", regions: ["fra1"] })).toString("base64");

function uploadRequest(person: string) {
  return new Request("http://localhost/api/uploadthing?actionType=upload&slug=file", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-person": person,
      "x-uploadthing-package": "test",
      "x-uploadthing-version": "7.0.0",
    },
    body: JSON.stringify({ files: [{ name: "a.png", size: 10, type: "image/png", lastModified: 1 }], input: null }),
  });
}

describe("request context", () => {
  it("never mixes up people who upload at the same moment", async () => {
    const seen = new Map<string, string | undefined>();
    const f = createUploadthing();
    const router = {
      file: f({ image: { maxFileSize: "4MB" } })
        .middleware(async ({ req }) => {
          const person = await inRequestContext(req, async () => {
            // Look twice around a pause, like a sign-in check followed by a database query.
            const before = signedIn.getStore();
            await new Promise((resolve) => setTimeout(resolve, 2));
            return before === signedIn.getStore() ? before : "changed halfway";
          });
          seen.set(req.headers.get("x-person")!, person);
          return {};
        })
        .onUploadComplete(() => {}),
    };
    // Nothing leaves the computer: UploadThing's own server is replaced by a fixed answer.
    const { POST } = createRouteHandler({
      router,
      config: { token: fakeToken, isDev: false, logLevel: "None", fetch: async () => Response.json({ ok: true }) },
    });
    const handler = keepRequestContext((req: Request) => POST(req as Parameters<typeof POST>[0]));

    const responses = await Promise.all(PEOPLE.map((person) => signedIn.run(person, () => handler(uploadRequest(person)))));

    expect(responses.map((r) => r.status)).toEqual(PEOPLE.map(() => 200));
    expect(Object.fromEntries(seen)).toEqual(Object.fromEntries(PEOPLE.map((person) => [person, person])));
  });

  it("refuses a request it has never seen", () => {
    expect(() => inRequestContext(new Request("http://localhost"), () => "secret")).toThrow("Unknown request");
  });
});

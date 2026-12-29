import { Inngest } from "inngest";

/** Inngest client. In development it talks to the local Inngest dev server when INNGEST_DEV=1. */
export const inngest = new Inngest({ id: "boardly" });

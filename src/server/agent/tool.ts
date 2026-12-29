import "server-only";
import type { z } from "zod";
import type { ActionResult } from "@/lib/types";
import { AppError, runAction, type ErrorCode } from "../errors";

/** One thing an AI agent can do in Boardly. */
export type AgentTool = {
  name: string;
  title: string;
  /** Tells the agent when and how to use the tool. */
  description: string;
  input: z.ZodObject;
  /** Read tools change nothing, so agent apps may run them without asking the person first. */
  kind: "read" | "write";
  run: (input: unknown) => Promise<ActionResult<unknown>>;
};

/** Defines a tool. Its input is always checked again here, whatever the agent's app did with it. */
export function defineTool<S extends z.ZodObject>(
  tool: Omit<AgentTool, "input" | "run"> & { input: S; run: (input: z.infer<S>) => Promise<unknown> },
): AgentTool {
  return { ...tool, run: (input) => runAction(async () => tool.run(tool.input.parse(input))) };
}

/** The data of a finished action; throws its error when it failed, so a tool stops there. */
export function unwrap<T>(result: ActionResult<T>): T {
  if (result.ok) return result.data;
  throw new AppError(result.code as ErrorCode, result.error);
}

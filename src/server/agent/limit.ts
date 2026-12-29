import "server-only";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { agentUsage } from "../db/schema";
import { AppError } from "../errors";
import type { AgentTool } from "./tool";

/** What one person's agents may do per minute, all together. */
export const AGENT_LIMITS = { requests: 60, changes: 30 };

/**
 * Counts a request and refuses it when the person's agents have done too much
 * this minute, so an agent stuck in a loop can't flood a board. The count is
 * in the database because the app can run as several copies at once, and one
 * statement does it all, so requests that arrive together are all counted.
 */
export async function countAgentRequest(userId: string, kind: AgentTool["kind"]) {
  const change = kind === "write" ? 1 : 0;
  const sameMinute = sql`${agentUsage.minute} = excluded.minute`;
  const [usage] = await db
    .insert(agentUsage)
    .values({ userId, minute: sql`date_trunc('minute', now())`, requests: 1, changes: change })
    .onConflictDoUpdate({
      target: agentUsage.userId,
      set: {
        minute: sql`excluded.minute`,
        requests: sql`case when ${sameMinute} then ${agentUsage.requests} else 0 end + 1`,
        changes: sql`case when ${sameMinute} then ${agentUsage.changes} else 0 end + excluded.changes`,
      },
    })
    .returning({ requests: agentUsage.requests, changes: agentUsage.changes });

  if (usage.requests > AGENT_LIMITS.requests || (change && usage.changes > AGENT_LIMITS.changes)) {
    throw new AppError("TOO_MANY", "Too many requests. Nothing was changed. Wait a minute, then go on.");
  }
}

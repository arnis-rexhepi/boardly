import { clerkInstrumentHandler } from "@clerk/mcp-tools/next";
import { agentAuthOptions, handleAgentRequest } from "@/server/agent/server";

/** Where AI agents connect. Every request needs an access token the person approved in Clerk. */
const handler = clerkInstrumentHandler(handleAgentRequest, { ...agentAuthOptions, reporting: false });

export { handler as DELETE, handler as GET, handler as POST };

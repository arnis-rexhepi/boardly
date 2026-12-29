import { metadataCorsHandler, protectedResourceMetadataHandler } from "@clerk/mcp-tools/next";
import { agentAuthOptions } from "@/server/agent/server";

/** Tells an AI agent's app where people sign in before it can connect to /mcp. */
export const GET = protectedResourceMetadataHandler(agentAuthOptions);
export const OPTIONS = metadataCorsHandler();

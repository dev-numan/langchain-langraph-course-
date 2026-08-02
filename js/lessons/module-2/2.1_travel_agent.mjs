/**
 * Module 2 – Lesson 2.1: Travel Agent (online MCP)
 *
 * Covers:
 *  - Connecting to a remote Streamable HTTP MCP server (kiwi.com)
 *  - Creating a travel-agent with memory + MCP tools
 */

import "../../shared/env.mjs";
import { createAgent } from "langchain";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { MemorySaver } from "@langchain/langgraph";

const client = new MultiServerMCPClient({
  travel_server: {
    transport: "streamable_http",
    url: "https://mcp.kiwi.com",
  },
});

const tools = await client.getTools();

const agent = createAgent({
  model: "gpt-5-nano",
  tools,
  checkpointer: new MemorySaver(),
  systemPrompt: "You are a travel agent. No follow up questions.",
});

const config = { configurable: { thread_id: "1" } };

const response = await agent.invoke(
  {
    messages: [
      {
        role: "user",
        content: "Get me a direct flight from San Francisco to Tokyo on March 31st",
      },
    ],
  },
  config
);

console.log("=== Travel Agent ===");
console.log(response.messages.at(-1).content);

await client.close();

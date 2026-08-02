/**
 * Module 2 – Lesson 2.1: MCP (Model Context Protocol)
 *
 * Covers:
 *  - Connecting to a local MCP server via stdio
 *  - Getting tools, resources, and prompts from the server
 *  - Creating an agent powered by MCP tools
 *  - Connecting to an online MCP server (mcp-server-time via npx)
 */

import "../../shared/env.mjs";
import { createAgent } from "langchain";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const mcpServerPath = resolve(__dirname, "../../mcp/2.1_mcp_server.mjs");

// ── Section 1: Local MCP server ────────────────────────────────────────────

const localClient = new MultiServerMCPClient({
  local_server: {
    transport: "stdio",
    command: "node",
    args: [mcpServerPath],
  },
});

const tools = await localClient.getTools();

// Read a resource from the server
const resources = await localClient.listResources("local_server");
console.log("=== Resources from local MCP server ===");
console.log(resources.resources?.map((r) => r.uri));

// Get the system prompt from the server
const promptResult = await localClient.getPrompt("local_server", "prompt", {});
const systemPrompt =
  promptResult.messages?.[0]?.content?.text ??
  "You are a helpful LangChain assistant.";

const agent = createAgent({
  model: "gpt-5-nano",
  tools,
  systemPrompt,
});

const config = { configurable: { thread_id: "1" } };

const response = await agent.invoke(
  {
    messages: [
      { role: "user", content: "Tell me about the langchain-mcp-adapters library" },
    ],
  },
  config
);

console.log("\n=== Local MCP agent response ===");
console.log(response.messages.at(-1).content);

await localClient.close();

// ── Section 2: Online MCP server (mcp-server-time via npx) ────────────────

console.log("\n=== Online MCP (mcp-server-time) ===");

const onlineClient = new MultiServerMCPClient({
  time: {
    transport: "stdio",
    command: "npx",
    args: ["-y", "mcp-server-time", "--local-timezone=America/New_York"],
  },
});

const timeTools = await onlineClient.getTools();

const timeAgent = createAgent({ model: "gpt-5-nano", tools: timeTools });

const timeResp = await timeAgent.invoke({
  messages: [{ role: "user", content: "What time is it?" }],
});

console.log(timeResp.messages.at(-1).content);

await onlineClient.close();

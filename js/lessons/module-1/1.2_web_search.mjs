/**
 * Module 1 – Lesson 1.2: Web Search
 *
 * Covers:
 *  - Agent without web search (knowledge cutoff limitation)
 *  - Defining a Tavily-backed web_search tool
 *  - Agent with web search enabled
 */

import { requireEnv } from "../../shared/env.mjs";
import { createAgent, tool } from "langchain";
import { tavily } from "@tavily/core";
import { z } from "zod";

const tavilyClient = tavily({ apiKey: requireEnv("TAVILY_API_KEY") });

// ── Section 1: Agent without web search ──────────────────────────────────

const agentNoSearch = createAgent({ model: "gpt-5-nano" });

const r1 = await agentNoSearch.invoke({
  messages: [{ role: "user", content: "How up to date is your training knowledge?" }],
});

console.log("=== Without web search ===");
console.log(r1.messages.at(-1).content);

// ── Section 2: Web search tool ────────────────────────────────────────────

const webSearch = tool(
  async ({ query }) => tavilyClient.search(query),
  {
    name: "web_search",
    description: "Search the web for information",
    schema: z.object({ query: z.string().describe("The search query") }),
  }
);

// Test the tool directly
const searchResult = await webSearch.invoke({
  query: "Who is current captain of t20 pakistan cricket team ?",
});
console.log("\n=== Direct tool invocation ===");
console.log(JSON.stringify(searchResult, null, 2));

// ── Section 3: Agent with web search ─────────────────────────────────────

const agentWithSearch = createAgent({
  model: "gpt-5-nano",
  tools: [webSearch],
});

const r2 = await agentWithSearch.invoke({
  messages: [{ role: "user", content: "Who is current captain of t20 pakistan cricket team ?" }],
});

console.log("\n=== With web search ===");
console.log(r2.messages.at(-1).content);

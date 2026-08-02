/**
 * Module 1 – Lesson 1.5: Project – Personal Chef
 *
 * Covers:
 *  - Combining web search + memory into a real assistant
 *  - Multi-turn conversation with persistent state
 */

import { requireEnv } from "../../shared/env.mjs";
import { createAgent, tool } from "langchain";
import { MemorySaver } from "@langchain/langgraph";
import { tavily } from "@tavily/core";
import { z } from "zod";

const tavilyClient = tavily({ apiKey: requireEnv("TAVILY_API_KEY") });

const webSearch = tool(
  async ({ query }) => tavilyClient.search(query),
  {
    name: "web_search",
    description: "Search the web for information",
    schema: z.object({ query: z.string() }),
  }
);

const systemPrompt = `
You are a personal chef. The user will give you a list of ingredients they have left over in their house.

Using the web search tool, search the web for recipes that can be made with the ingredients they have.

Return recipe suggestions and eventually the recipe instructions to the user, if requested.
`;

const agent = createAgent({
  model: "gpt-5-nano",
  tools: [webSearch],
  systemPrompt,
  checkpointer: new MemorySaver(),
});

const config = { configurable: { thread_id: "1" } };

// First turn: suggest recipes
const r1 = await agent.invoke(
  { messages: [{ role: "user", content: "I have some leftover chicken and rice. What can I make?" }] },
  config
);

console.log("=== Personal Chef – recipe suggestions ===");
console.log(r1.messages.at(-1).content);

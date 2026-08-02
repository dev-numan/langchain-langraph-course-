/**
 * Module 2 – Lesson 2.2: Runtime Context
 *
 * Covers:
 *  - Passing static per-run context via contextSchema
 *  - Agent auto-populating the system message from context
 *  - Tools reading context via runtime.context
 */

import "../../shared/env.mjs";
import { createAgent, tool } from "langchain";
import { z } from "zod";

// ── Context schema ─────────────────────────────────────────────────────────

const contextSchema = z.object({
  favourite_colour: z.string().default("blue"),
  least_favourite_colour: z.string().default("yellow"),
});

// ── Section 1: Agent auto-injects context into system prompt ───────────────

const agentBasic = createAgent({
  model: "gpt-5-nano",
  contextSchema,
});

const r1 = await agentBasic.invoke(
  { messages: [{ role: "user", content: "What is my favourite colour?" }] },
  { context: { favourite_colour: "blue", least_favourite_colour: "yellow" } }
);

console.log("=== Context injected into agent ===");
console.log(r1.messages.at(-1).content);

// ── Section 2: Tools reading context ──────────────────────────────────────

const getFavouriteColour = tool(
  async (_args, runtime) => runtime.context?.favourite_colour ?? "unknown",
  {
    name: "get_favourite_colour",
    description: "Get the favourite colour of the user",
    schema: z.object({}),
  }
);

const getLeastFavouriteColour = tool(
  async (_args, runtime) => runtime.context?.least_favourite_colour ?? "unknown",
  {
    name: "get_least_favourite_colour",
    description: "Get the least favourite colour of the user",
    schema: z.object({}),
  }
);

const agentWithTools = createAgent({
  model: "gpt-5-nano",
  tools: [getFavouriteColour, getLeastFavouriteColour],
  contextSchema,
});

const r2 = await agentWithTools.invoke(
  { messages: [{ role: "user", content: "What is my favourite colour?" }] },
  { context: { favourite_colour: "blue", least_favourite_colour: "yellow" } }
);

console.log("\n=== Default context, tool read ===");
console.log(r2.messages.at(-1).content);

const r3 = await agentWithTools.invoke(
  { messages: [{ role: "user", content: "What is my favourite colour?" }] },
  { context: { favourite_colour: "green", least_favourite_colour: "yellow" } }
);

console.log("\n=== Custom context (green), tool read ===");
console.log(r3.messages.at(-1).content);

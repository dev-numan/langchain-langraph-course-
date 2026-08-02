/**
 * Module 1 – Lesson 1.2: Tools
 *
 * Covers:
 *  - Defining tools with the `tool()` helper and Zod schemas
 *  - Invoking tools directly
 *  - Attaching tools to an agent
 *  - Inspecting tool calls in the message history
 */

import "../../shared/env.mjs";
import { createAgent, tool } from "langchain";
import { z } from "zod";

// ── Section 1: Tool definition ────────────────────────────────────────────

const squareRoot = tool(
  ({ x }) => Math.sqrt(x),
  {
    name: "square_root",
    description: "Calculate the square root of a number",
    schema: z.object({ x: z.number().describe("The number to take the square root of") }),
  }
);

// Direct tool invocation
const sqrtResult = await squareRoot.invoke({ x: 467 });
console.log("=== Direct tool call – sqrt(467) ===");
console.log(sqrtResult);

// ── Section 2: Adding tools to an agent ───────────────────────────────────

const agent = createAgent({
  model: "gpt-4o-mini",
  tools: [squareRoot],
  systemPrompt:
    "You are an arithmetic wizard. Use your tools to calculate the square root and square of any number.",
});

const response = await agent.invoke({
  messages: [{ role: "user", content: "What is the square root of 467?" }],
});

console.log("\n=== Agent with tool ===");
console.log(response.messages.at(-1).content);

// ── Section 3: Inspect message history ────────────────────────────────────

console.log("\n=== Full message thread ===");
for (const msg of response.messages) {
  const role = msg.type ?? msg.constructor.name;
  const content = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
  const toolCalls = msg.tool_calls?.length ? ` [tool_calls: ${JSON.stringify(msg.tool_calls)}]` : "";
  console.log(`[${role}] ${content}${toolCalls}`);
}

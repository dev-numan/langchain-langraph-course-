/**
 * Module 2 – Lesson 2.3: Multi-Agent Systems
 *
 * Covers:
 *  - Creating specialist subagents
 *  - Wrapping subagents as tools for a main orchestrator agent
 *  - Testing the full multi-agent pipeline
 */

import "../../shared/env.mjs";
import { createAgent, tool } from "langchain";
import { z } from "zod";

// ── Subagent tools ─────────────────────────────────────────────────────────

const squareRoot = tool(
  ({ x }) => Math.sqrt(x),
  {
    name: "square_root",
    description: "Calculate the square root of a number",
    schema: z.object({ x: z.number() }),
  }
);

const square = tool(
  ({ x }) => x ** 2,
  {
    name: "square",
    description: "Calculate the square of a number",
    schema: z.object({ x: z.number() }),
  }
);

// ── Subagents ──────────────────────────────────────────────────────────────

const subagent1 = createAgent({ model: "gpt-5-nano", tools: [squareRoot] });
const subagent2 = createAgent({ model: "gpt-5-nano", tools: [square] });

// ── Subagent caller tools ──────────────────────────────────────────────────

const callSubagent1 = tool(
  async ({ x }) => {
    const resp = await subagent1.invoke({
      messages: [{ role: "user", content: `Calculate the square root of ${x}` }],
    });
    return resp.messages.at(-1).content;
  },
  {
    name: "call_subagent_1",
    description: "Call subagent 1 in order to calculate the square root of a number",
    schema: z.object({ x: z.number() }),
  }
);

const callSubagent2 = tool(
  async ({ x }) => {
    const resp = await subagent2.invoke({
      messages: [{ role: "user", content: `Calculate the square of ${x}` }],
    });
    return resp.messages.at(-1).content;
  },
  {
    name: "call_subagent_2",
    description: "Call subagent 2 in order to calculate the square of a number",
    schema: z.object({ x: z.number() }),
  }
);

// ── Main orchestrator agent ────────────────────────────────────────────────

const mainAgent = createAgent({
  model: "gpt-5-nano",
  tools: [callSubagent1, callSubagent2],
  systemPrompt:
    "You are a helpful assistant who can call subagents to calculate the square root or square of a number.",
});

const response = await mainAgent.invoke({
  messages: [{ role: "user", content: "What is the square root of 456?" }],
});

console.log("=== Multi-agent: square root of 456 ===");
console.log(response.messages.at(-1).content);

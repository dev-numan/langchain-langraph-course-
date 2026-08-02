/**
 * Module 2 – Lesson 2.2: State
 *
 * Covers:
 *  - Custom state schema with StateSchema
 *  - Writing to state from a tool via Command + ToolMessage
 *  - Reading state from a tool via runtime
 */

import "../../shared/env.mjs";
import { createAgent, tool, ToolMessage } from "langchain";
import { StateSchema, MemorySaver, Command } from "@langchain/langgraph";
import { z } from "zod";

// ── Custom state ───────────────────────────────────────────────────────────

const CustomState = new StateSchema({
  favourite_colour: z.string().optional(),
});

// ── Write to state ─────────────────────────────────────────────────────────

const updateFavouriteColour = tool(
  async ({ favourite_colour }, runtime) => {
    return new Command({
      update: {
        favourite_colour,
        messages: [
          new ToolMessage({
            content: "Successfully updated favourite colour",
            tool_call_id: runtime.toolCall?.id ?? runtime.tool_call_id ?? "",
          }),
        ],
      },
    });
  },
  {
    name: "update_favourite_colour",
    description: "Update the favourite colour of the user in the state once they've revealed it.",
    schema: z.object({
      favourite_colour: z.string().describe("The user's favourite colour"),
    }),
  }
);

// ── Read from state ────────────────────────────────────────────────────────

const readFavouriteColour = tool(
  async (_args, runtime) => {
    return runtime.state?.favourite_colour ?? "No favourite colour found in state";
  },
  {
    name: "read_favourite_colour",
    description: "Read the favourite colour of the user from the state.",
    schema: z.object({}),
  }
);

// ── Agent ──────────────────────────────────────────────────────────────────

const agentWriteOnly = createAgent({
  model: "gpt-5-nano",
  tools: [updateFavouriteColour],
  checkpointer: new MemorySaver(),
  stateSchema: CustomState,
});

// Trigger write to state
const r1 = await agentWriteOnly.invoke(
  { messages: [{ role: "user", content: "My favourite colour is green" }] },
  { configurable: { thread_id: "1" } }
);

console.log("=== Write to state ===");
console.log("favourite_colour:", r1.favourite_colour);

// ── Agent with read+write ──────────────────────────────────────────────────

const agentReadWrite = createAgent({
  model: "gpt-5-nano",
  tools: [updateFavouriteColour, readFavouriteColour],
  checkpointer: new MemorySaver(),
  stateSchema: CustomState,
});

const r2 = await agentReadWrite.invoke(
  { messages: [{ role: "user", content: "My favourite colour is green" }] },
  { configurable: { thread_id: "1" } }
);

const r3 = await agentReadWrite.invoke(
  { messages: [{ role: "user", content: "What's my favourite colour?" }] },
  { configurable: { thread_id: "1" } }
);

console.log("\n=== Read state ===");
console.log(r3.messages.at(-1).content);

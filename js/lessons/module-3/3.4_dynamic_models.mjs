/**
 * Module 3 – Lesson 3.4: Dynamic Models
 *
 * Covers:
 *  - wrapModelCall middleware to swap the LLM based on conversation length
 *  - Short conversations use a fast/cheap model
 *  - Long conversations (>10 msgs) escalate to a larger model
 */

import "../../shared/env.mjs";
import { createAgent, createMiddleware } from "langchain";
import { ChatOpenAI } from "@langchain/openai";

// ── Models ─────────────────────────────────────────────────────────────────

const standardModel = new ChatOpenAI({ model: "gpt-5-nano" });
// Use a different capable model for long conversations
const largeModel = new ChatOpenAI({ model: "gpt-4o" });

// ── Dynamic model middleware ───────────────────────────────────────────────

const stateBasedModel = createMiddleware({
  name: "StateBasedModel",
  wrapModelCall: (request, handler) => {
    const messageCount = request.messages?.length ?? 0;
    const model = messageCount > 10 ? largeModel : standardModel;
    return handler({ ...request, model });
  },
});

// ── Agent ──────────────────────────────────────────────────────────────────

const agent = createAgent({
  model: "gpt-5-nano",
  middleware: [stateBasedModel],
  systemPrompt: "You are roleplaying a real life helpful office intern.",
});

// Short conversation – uses standard model
const r1 = await agent.invoke({
  messages: [{ role: "user", content: "Did you water the office plant today?" }],
});

console.log("=== Short conversation ===");
console.log(r1.messages.at(-1).content);
console.log("Model:", r1.messages.at(-1).response_metadata?.model_name ?? "(unknown)");

// Long conversation (>10 messages) – triggers large model
const r2 = await agent.invoke({
  messages: [
    { role: "user", content: "Did you water the office plant today?" },
    { role: "assistant", content: "Yes, I gave it a light watering this morning." },
    { role: "user", content: "Has it grown much this week?" },
    { role: "assistant", content: "It's sprouted two new leaves since Monday." },
    { role: "user", content: "Are the leaves still turning yellow on the edges?" },
    { role: "assistant", content: "A little, but it's looking healthier overall." },
    { role: "user", content: "Did you remember to rotate the pot toward the window?" },
    { role: "assistant", content: "I rotated it a quarter turn so it gets more even light." },
    { role: "user", content: "How often should we be fertilizing this plant?" },
    { role: "assistant", content: "About once every two weeks with a diluted liquid fertilizer." },
    { role: "user", content: "When should we expect to have to replace the pot?" },
  ],
});

console.log("\n=== Long conversation (escalated model) ===");
console.log(r2.messages.at(-1).content);
console.log("Model:", r2.messages.at(-1).response_metadata?.model_name ?? "(unknown)");

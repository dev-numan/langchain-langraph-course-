/**
 * Module 1 – Lesson 1.1: Foundational Models
 *
 * Covers:
 *  - Initialising and invoking a model directly
 *  - Customising model parameters (temperature)
 *  - Switching providers
 *  - Creating agents from models
 *  - Streaming output
 */

import "../../shared/env.mjs";
import { createAgent } from "langchain";
import { ChatOpenAI } from "@langchain/openai";

// ── Section 1: Init and invoke a model directly ────────────────────────────

const model = new ChatOpenAI({ model: "gpt-5-nano" });

const modelResponse = await model.invoke("What's the capital of the Moon?");

console.log("=== Direct model invocation ===");
console.log(modelResponse.content);
console.log("\nResponse metadata:");
console.log(modelResponse.response_metadata ?? modelResponse.responseMetadata);

// ── Section 2: Custom temperature ─────────────────────────────────────────

const creativeMmodel = new ChatOpenAI({ model: "gpt-5-nano", temperature: 1.0 });
const creativeResp = await creativeMmodel.invoke("What's the capital of the Moon?");
console.log("\n=== Temperature 1.0 ===");
console.log(creativeResp.content);

// ── Section 3: Create an agent and invoke it ──────────────────────────────

const agent = createAgent({ model: "gpt-5-nano" });

const agentResp = await agent.invoke({
  messages: [{ role: "user", content: "What's the capital of the Moon?" }],
});

console.log("\n=== Agent invocation ===");
console.log(agentResp.messages.at(-1).content);

// ── Section 4: Multi-turn conversation ────────────────────────────────────

const multiTurnResp = await agent.invoke({
  messages: [
    { role: "user", content: "What's the capital of the Moon?" },
    { role: "assistant", content: "The capital of the Moon is Luna City." },
    { role: "user", content: "Interesting, tell me more about Luna City" },
  ],
});

console.log("\n=== Multi-turn conversation ===");
console.log(multiTurnResp.messages.at(-1).content);

// ── Section 5: Streaming ───────────────────────────────────────────────────

console.log("\n=== Streaming output ===");
for await (const [token] of agent.stream(
  {
    messages: [
      {
        role: "user",
        content: "Tell me all about Luna City, the capital of the Moon",
      },
    ],
  },
  { streamMode: "messages" }
)) {
  if (token?.content) process.stdout.write(token.content);
}
console.log();

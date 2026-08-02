

import "../../shared/env.mjs";
import { createAgent } from "langchain";
import { z } from "zod";

// ── Section 1: Basic prompting ─────────────────────────────────────────────

const agent = createAgent({ model: "gpt-5-nano" });

const response1 = await agent.invoke({
  messages: [{ role: "user", content: "What's the capital of the moon?" }],
});

console.log("=== Basic prompt ===");
console.log(response1.messages.at(-1).content);

// ── Section 2: System prompt (persona) ────────────────────────────────────

const scifiAgent = createAgent({
  model: "gpt-5-nano",
  systemPrompt:
    "You are a science fiction writer, create a capital city at the users request.",
});

const response2 = await scifiAgent.invoke({
  messages: [{ role: "user", content: "What's the capital of the moon?" }],
});

console.log("\n=== System prompt – persona ===");
console.log(response2.messages.at(-1).content);

// ── Section 3: Few-shot examples in system prompt ─────────────────────────

const fewShotAgent = createAgent({
  model: "gpt-5-nano",
  systemPrompt: `
You are a science fiction writer, create a space capital city at the users request.

User: What is the capital of mars?
Scifi Writer: Marsialis

User: What is the capital of Venus?
Scifi Writer: Venusovia
`,
});

const response3 = await fewShotAgent.invoke({
  messages: [{ role: "user", content: "What's the capital of the moon?" }],
});

console.log("\n=== Few-shot system prompt ===");
console.log(response3.messages.at(-1).content);

// ── Section 4: Structured output with Zod ─────────────────────────────────

const CapitalInfo = z.object({
  name: z.string(),
  location: z.string(),
  vibe: z.string(),
  economy: z.string(),
});

const structuredAgent = createAgent({
  model: "gpt-5-nano",
  systemPrompt:
    "You are a science fiction writer, create a capital city at the users request.",
  responseFormat: CapitalInfo,
});

const response4 = await structuredAgent.invoke({
  messages: [{ role: "user", content: "What is the capital of The Moon?" }],
});

const capital = response4.structuredResponse;
console.log("\n=== Structured output ===");
console.log(capital);
console.log(`\n${capital.name} is a city located at ${capital.location}`);

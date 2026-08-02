
import "../../shared/env.mjs";
import { createAgent } from "langchain";
import { MemorySaver } from "@langchain/langgraph";

// ── Section 1: No memory ───────────────────────────────────────────────────

const agentNoMemory = createAgent({ model: "gpt-5-nano" });

await agentNoMemory.invoke({
  messages: [{ role: "user", content: "Hello my name is Seán and my favourite colour is green" }],
});

const noMemResp = await agentNoMemory.invoke({
  messages: [{ role: "user", content: "What's my favourite colour?" }],
});

console.log("=== No memory – second invocation ===");
console.log(noMemResp.messages.at(-1).content);

// ── Section 2: With InMemorySaver ─────────────────────────────────────────

const agentWithMemory = createAgent({
  model: "gpt-5-nano",
  checkpointer: new MemorySaver(),
});

const config = { configurable: { thread_id: "1" } };

await agentWithMemory.invoke(
  { messages: [{ role: "user", content: "Hello my name is Seán and my favourite colour is green" }] },
  config
);

const memResp = await agentWithMemory.invoke(
  { messages: [{ role: "user", content: "What's my favourite colour?" }] },
  config
);

console.log("\n=== With memory – second invocation ===");
console.log(memResp.messages.at(-1).content);

/**
 * Module 3 – Lesson 3.2: Managing Messages
 *
 * Covers:
 *  - Summarization middleware to compress long conversation history
 *  - Custom beforeModel middleware to trim/remove tool messages
 */

import "../../shared/env.mjs";
import { createAgent, createMiddleware, summarizationMiddleware } from "langchain";
import { MemorySaver } from "@langchain/langgraph";
import { RemoveMessage, ToolMessage } from "@langchain/core/messages";

// ── Section 1: Summarization middleware ───────────────────────────────────

const agentSummarize = createAgent({
  model: "gpt-5-nano",
  checkpointer: new MemorySaver(),
  middleware: [
    summarizationMiddleware({
      model: "gpt-4o-mini",
      trigger: { tokens: 100 },
      keep: { messages: 1 },
    }),
  ],
});

const summaryResp = await agentSummarize.invoke(
  {
    messages: [
      { role: "user", content: "What is the capital of the moon?" },
      { role: "assistant", content: "The capital of the moon is Lunapolis." },
      { role: "user", content: "What is the weather in Lunapolis?" },
      { role: "assistant", content: "Skies are clear, with a high of 120C and a low of -100C." },
      { role: "user", content: "How many cheese miners live in Lunapolis?" },
      { role: "assistant", content: "There are 100,000 cheese miners living in Lunapolis." },
      { role: "user", content: "Do you think the cheese miners' union will strike?" },
      { role: "assistant", content: "Yes, because they are unhappy with the new president." },
      {
        role: "user",
        content: "If you were Lunapolis' new president how would you respond to the cheese miners' union?",
      },
    ],
  },
  { configurable: { thread_id: "1" } }
);

console.log("=== Summarization middleware ===");
console.log("First message:", summaryResp.messages[0].content);
console.log("Last message:", summaryResp.messages.at(-1).content);

// ── Section 2: Trim/delete tool messages middleware ────────────────────────

const trimToolMessages = createMiddleware({
  name: "TrimToolMessages",
  beforeModel: (state) => {
    const toolMessages = state.messages.filter((m) => m instanceof ToolMessage);
    if (toolMessages.length === 0) return;
    return {
      messages: toolMessages.map((m) => new RemoveMessage({ id: m.id })),
    };
  },
});

const agentTrim = createAgent({
  model: "gpt-5-nano",
  checkpointer: new MemorySaver(),
  middleware: [trimToolMessages],
});

const trimResp = await agentTrim.invoke(
  {
    messages: [
      { role: "user", content: "My device won't turn on. What should I do?" },
      new ToolMessage({ content: "blorp-x7 initiating diagnostic ping…", tool_call_id: "1" }),
      { role: "assistant", content: "Is the device plugged in and turned on?" },
      { role: "user", content: "Yes, it's plugged in and turned on." },
      new ToolMessage({ content: "temp=42C voltage=2.9v … greeble complete.", tool_call_id: "2" }),
      { role: "assistant", content: "Is the device showing any lights or indicators?" },
      { role: "user", content: "What's the temperature of the device?" },
    ],
  },
  { configurable: { thread_id: "2" } }
);

console.log("\n=== Trim tool messages ===");
console.log(trimResp.messages.at(-1).content);

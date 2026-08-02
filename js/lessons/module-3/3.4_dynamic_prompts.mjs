/**
 * Module 3 – Lesson 3.4: Dynamic Prompts
 *
 * Covers:
 *  - Using wrapModelCall to dynamically modify the system prompt at runtime
 *  - Reading per-run context to choose which language to respond in
 */

import "../../shared/env.mjs";
import { createAgent, createMiddleware } from "langchain";
import { z } from "zod";

// ── Context schema ─────────────────────────────────────────────────────────

const contextSchema = z.object({
  user_language: z.string().default("English"),
});

// ── Dynamic prompt middleware ──────────────────────────────────────────────

const userLanguagePrompt = createMiddleware({
  name: "UserLanguagePrompt",
  contextSchema,
  wrapModelCall: (request, handler) => {
    const userLanguage = request.runtime?.context?.user_language ?? "English";
    const basePrompt = "You are a helpful assistant.";
    const systemPrompt =
      userLanguage !== "English"
        ? `${basePrompt} only respond in ${userLanguage}.`
        : basePrompt;

    return handler({ ...request, systemPrompt });
  },
});

// ── Agent ──────────────────────────────────────────────────────────────────

const agent = createAgent({
  model: "gpt-5-nano",
  contextSchema,
  middleware: [userLanguagePrompt],
});

// Irish
const r1 = await agent.invoke(
  { messages: [{ role: "user", content: "Hello, how are you?" }] },
  { context: { user_language: "Irish" } }
);
console.log("=== Irish ===");
console.log(r1.messages.at(-1).content);

// Spanish
const r2 = await agent.invoke(
  { messages: [{ role: "user", content: "Hello, how are you?" }] },
  { context: { user_language: "Spanish" } }
);
console.log("\n=== Spanish ===");
console.log(r2.messages.at(-1).content);

// French
const r3 = await agent.invoke(
  { messages: [{ role: "user", content: "Hello, how are you?" }] },
  { context: { user_language: "French" } }
);
console.log("\n=== French ===");
console.log(r3.messages.at(-1).content);

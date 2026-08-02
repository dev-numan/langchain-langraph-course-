/**
 * Module 3 – Lesson 3.7: Persistent / Long-Term Memory
 *
 * LangGraph has TWO memory systems:
 *
 *   1. CHECKPOINTER (SqliteSaver / PostgresSaver)
 *      - Saves conversation + agent state per thread_id
 *      - Survives app restarts
 *      - Scope: ONE conversation thread
 *      - Use for: chat history, HITL, email drafts in a session
 *
 *   2. STORE (InMemoryStore / PostgresStore)
 *      - Saves key-value facts across ALL threads
 *      - Scope: cross-conversation (per user)
 *      - Use for: "user prefers casual tone", favourite colour, settings
 *
 * Run:
 *   cd js && npm run lesson:3.7-persistent-memory
 */

import "../../shared/env.mjs";
import { createAgent, tool } from "langchain";
import { InMemoryStore } from "@langchain/langgraph";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { mkdirSync } from "fs";
import { z } from "zod";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "../../data");
mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = resolve(DATA_DIR, "agent-memory.db");

// ── Part 1: SQLite checkpointer (persists per thread) ─────────────────────

const checkpointer = SqliteSaver.fromConnString(DB_PATH);

function makeAgent(store) {
  return createAgent({
    model: "gpt-5-nano",
    checkpointer,
    store,
    systemPrompt:
      "You are a helpful assistant. Remember what the user tells you in this conversation.",
  });
}

const THREAD = "user-sean-chat";

console.log("=== Part 1: SQLite checkpointer (survives restarts) ===\n");
console.log(`Database file: ${DB_PATH}\n`);

// "Session 1" — user introduces themselves
const agent1 = makeAgent();
await agent1.invoke(
  { messages: [{ role: "user", content: "My name is Seán and my favourite colour is green." }] },
  { configurable: { thread_id: THREAD } }
);

console.log("Session 1: saved name + colour to SQLite.\n");

// Simulate app restart: new agent instance, SAME db + thread_id
console.log("--- Simulating app restart (new agent, same DB) ---\n");

const agent2 = makeAgent();
const resumed = await agent2.invoke(
  { messages: [{ role: "user", content: "What's my favourite colour?" }] },
  { configurable: { thread_id: THREAD } }
);

console.log("Session 2 (after restart):");
console.log(resumed.messages.at(-1).content);

// ── Part 2: Store (cross-thread long-term memory) ─────────────────────────

console.log("\n=== Part 2: Store (memory across different threads) ===\n");

const store = new InMemoryStore();

// Tool: save a user preference to the store (accessible from any thread)
const savePreference = tool(
  async ({ key, value }, runtime) => {
    const userId = runtime.context?.user_id ?? "default-user";
    await runtime.store?.put(["users", userId], key, { value });
    return `Saved preference: ${key} = ${value}`;
  },
  {
    name: "save_preference",
    description: "Save a user preference for long-term memory (tone, name, etc.)",
    schema: z.object({
      key: z.string(),
      value: z.string(),
    }),
  }
);

const getPreference = tool(
  async ({ key }, runtime) => {
    const userId = runtime.context?.user_id ?? "default-user";
    const item = await runtime.store?.get(["users", userId], key);
    return item?.value?.value ?? `No preference saved for ${key}`;
  },
  {
    name: "get_preference",
    description: "Read a saved user preference",
    schema: z.object({ key: z.string() }),
  }
);

const contextSchema = z.object({
  user_id: z.string().default("sean"),
});

const agentWithStore = createAgent({
  model: "gpt-5-nano",
  tools: [savePreference, getPreference],
  checkpointer: SqliteSaver.fromConnString(DB_PATH),
  store,
  contextSchema,
  systemPrompt:
    "You help users manage preferences. Use save_preference to remember things. Use get_preference to recall them.",
});

const userContext = { context: { user_id: "sean" } };

// Thread A: save preference
await agentWithStore.invoke(
  { messages: [{ role: "user", content: "Remember my email tone preference: always casual and short." }] },
  { configurable: { thread_id: "thread-A" }, ...userContext }
);

console.log("Thread A: saved email tone preference.\n");

// Thread B: different conversation, same user — store remembers
const crossThread = await agentWithStore.invoke(
  { messages: [{ role: "user", content: "What is my email tone preference?" }] },
  { configurable: { thread_id: "thread-B" }, ...userContext }
);

console.log("Thread B (different chat, same user):");
console.log(crossThread.messages.at(-1).content);

console.log("\n--- Production tip ---");
console.log("Dev:  SqliteSaver + InMemoryStore (this lesson)");
console.log("Prod: PostgresSaver + PostgresStore from @langchain/langgraph-checkpoint-postgres");

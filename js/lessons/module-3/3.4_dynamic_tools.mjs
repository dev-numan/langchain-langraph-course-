/**
 * Module 3 – Lesson 3.4: Dynamic Tools
 *
 * Covers:
 *  - wrapModelCall middleware to restrict tool access based on user role
 *  - Internal users get all tools; external users only get web search
 */

import { requireEnv } from "../../shared/env.mjs";
import { createAgent, tool, createMiddleware } from "langchain";
import { tavily } from "@tavily/core";
import { z } from "zod";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = resolve(__dirname, "../../../../notebooks/module-2/resources/Chinook.db");

const tavilyClient = tavily({ apiKey: requireEnv("TAVILY_API_KEY") });

// ── Tools ──────────────────────────────────────────────────────────────────

const webSearch = tool(
  async ({ query }) => tavilyClient.search(query),
  {
    name: "web_search",
    description: "Search the web for information",
    schema: z.object({ query: z.string() }),
  }
);

const sqlQuery = tool(
  ({ query }) => {
    try {
      const db = new Database(dbPath, { readonly: true });
      const rows = db.prepare(query).all();
      db.close();
      return JSON.stringify(rows);
    } catch (e) {
      return `Error: ${e}`;
    }
  },
  {
    name: "sql_query",
    description: "Obtain information from the database using SQL queries",
    schema: z.object({ query: z.string() }),
  }
);

// ── Context schema ─────────────────────────────────────────────────────────

const contextSchema = z.object({
  user_role: z.string().default("external"),
});

// ── Dynamic tool middleware ────────────────────────────────────────────────

const dynamicToolCall = createMiddleware({
  name: "DynamicToolCall",
  contextSchema,
  wrapModelCall: (request, handler) => {
    const userRole = request.runtime?.context?.user_role ?? "external";
    if (userRole !== "internal") {
      // External users only get web search
      return handler({ ...request, tools: [webSearch] });
    }
    return handler(request);
  },
});

// ── Agent ──────────────────────────────────────────────────────────────────

const agent = createAgent({
  model: "gpt-5-nano",
  tools: [webSearch, sqlQuery],
  middleware: [dynamicToolCall],
  contextSchema,
});

// External user – should use web search only
const r1 = await agent.invoke(
  { messages: [{ role: "user", content: "How many artists are in the database?" }] },
  { context: { user_role: "external" } }
);

console.log("=== External user (web search only) ===");
console.log(r1.messages.at(-1).content);

// Internal user – has access to sql_query
const r2 = await agent.invoke(
  { messages: [{ role: "user", content: "How many artists are in the database?" }] },
  { context: { user_role: "internal" } }
);

console.log("\n=== Internal user (all tools) ===");
console.log(r2.messages.at(-1).content);

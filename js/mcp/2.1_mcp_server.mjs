/**
 * Module 2 – MCP Server (JS equivalent of notebooks/module-2/resources/2.1_mcp_server.py)
 *
 * Provides:
 *  - tool:     search_web   – Tavily-backed web search
 *  - resource: github://langchain-ai/langchain-mcp-adapters/main/README.md
 *  - prompt:   prompt       – LangChain assistant system prompt
 *
 * Run via stdio:
 *   node mcp/2.1_mcp_server.mjs
 *
 * Important: use console.error() for any logging – stdout must only carry JSON-RPC.
 */

import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../../.env") });

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { tavily } from "@tavily/core";
import { z } from "zod";

const tavilyClient = tavily({ apiKey: process.env.TAVILY_API_KEY });

const server = new McpServer({ name: "mcp_server", version: "1.0.0" });

// ── Tool: search_web ──────────────────────────────────────────────────────

server.registerTool(
  "search_web",
  {
    description: "Search the web for information",
    inputSchema: { query: z.string().describe("Search query") },
  },
  async ({ query }) => {
    const results = await tavilyClient.search(query);
    return {
      content: [{ type: "text", text: JSON.stringify(results) }],
    };
  }
);

// ── Resource: langchain-mcp-adapters README ───────────────────────────────

server.registerResource(
  "github://langchain-ai/langchain-mcp-adapters/main/README.md",
  "github://langchain-ai/langchain-mcp-adapters/main/README.md",
  {
    description: "Resource for accessing langchain-ai/langchain-mcp-adapters/README.md file",
    mimeType: "text/markdown",
  },
  async () => {
    try {
      const resp = await fetch(
        "https://raw.githubusercontent.com/langchain-ai/langchain-mcp-adapters/main/README.md"
      );
      const text = await resp.text();
      return { contents: [{ uri: "github://langchain-ai/langchain-mcp-adapters/main/README.md", text }] };
    } catch (err) {
      return { contents: [{ uri: "github://langchain-ai/langchain-mcp-adapters/main/README.md", text: `Error: ${err}` }] };
    }
  }
);

// ── Prompt: langchain assistant ───────────────────────────────────────────

server.registerPrompt(
  "prompt",
  { description: "Analyze data from a langchain-ai repo file with comprehensive insights" },
  () => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `You are a helpful assistant that answers user questions about LangChain, LangGraph and LangSmith.

You can use the following tools/resources to answer user questions:
- search_web: Search the web for information
- github_file: Access the langchain-ai repo files

If the user asks a question that is not related to LangChain, LangGraph or LangSmith, you should say "I'm sorry, I can only answer questions about LangChain, LangGraph and LangSmith."

You may try multiple tool and resource calls to answer the user's question.

You may also ask clarifying questions to the user to better understand their question.`,
        },
      },
    ],
  })
);

// ── Start ─────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("[mcp_server] Running on stdio");

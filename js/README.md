# JavaScript / Node.js Track

This directory is the **Node.js companion** to the LangChain Foundations course.
Every Python notebook in `notebooks/` has an equivalent `.mjs` script here.

> The Python notebooks are unchanged – you can run either track independently.

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 18 |
| npm | ≥ 9 |

---

## Setup

From **this directory** (`js/`):

```bash
npm install
```

Keys are read from the root `.env` file (one level up from `js/`).
Make sure it is populated before running lessons. At minimum you need:

```
OPENAI_API_KEY=sk-...
```

For lessons that use web search:

```
TAVILY_API_KEY=tvly-...
```

---

## Running a lesson

```bash
# From the js/ directory
npm run lesson:<name>
```

### Module 1 – Create Agent

| Script | Command |
|--------|---------|
| 1.1 Prompting | `npm run lesson:1.1-prompting` |
| 1.1 Foundational Models | `npm run lesson:1.1-models` |
| 1.2 Tools | `npm run lesson:1.2-tools` |
| 1.2 Web Search | `npm run lesson:1.2-web-search` |
| 1.3 Memory | `npm run lesson:1.3-memory` |
| 1.4 Multimodal Messages | `npm run lesson:1.4-multimodal` |
| 1.5 Personal Chef (project) | `npm run lesson:1.5-personal-chef` |

**Multimodal image input** – pass an image file as an argument:
```bash
node lessons/module-1/1.4_multimodal_messages.mjs /path/to/image.png
```

### Module 2 – Advanced Agent

| Script | Command |
|--------|---------|
| 2.1 MCP (local + online) | `npm run lesson:2.1-mcp` |
| 2.1 Travel Agent (MCP HTTP) | `npm run lesson:2.1-travel-agent` |
| 2.2 State | `npm run lesson:2.2-state` |
| 2.2 Runtime Context | `npm run lesson:2.2-runtime-context` |
| 2.3 Multi-Agent | `npm run lesson:2.3-multi-agent` |
| 2.4 Wedding Planners (project) | `npm run lesson:2.4-wedding-planners` |

> **2.4 Wedding Planners** requires:
> - `TAVILY_API_KEY` for venue search
> - The Chinook SQLite database at `notebooks/module-2/resources/Chinook.db`
> - The kiwi.com MCP server reachable at `https://mcp.kiwi.com`

### Module 3 – Production-Ready Agent

| Script | Command |
|--------|---------|
| 3.2 Managing Messages | `npm run lesson:3.2-managing-messages` |
| 3.3 Human in the Loop | `npm run lesson:3.3-hitl` |
| 3.4 Dynamic Prompts | `npm run lesson:3.4-dynamic-prompts` |
| 3.4 Dynamic Models | `npm run lesson:3.4-dynamic-models` |
| 3.4 Dynamic Tools | `npm run lesson:3.4-dynamic-tools` |
| 3.5 Email Agent (project) | `npm run lesson:3.5-email-agent` |

> **3.4 Dynamic Tools / 3.5 Email Agent** require the Chinook DB for SQL queries.

---

## MCP server

The local MCP server used in lesson 2.1 is at `mcp/2.1_mcp_server.mjs`.
It is spawned automatically by the lesson script via stdio transport.
You can also run it standalone:

```bash
npm run mcp-server
```

It provides:
- **Tool** `search_web` – Tavily-backed web search
- **Resource** `github://langchain-ai/langchain-mcp-adapters/main/README.md`
- **Prompt** `prompt` – LangChain assistant system prompt

---

## Project structure

```
js/
├── package.json
├── README.md
├── shared/
│   └── env.mjs            # loads ../.env and validates keys
├── mcp/
│   └── 2.1_mcp_server.mjs # local JS MCP server (stdio)
└── lessons/
    ├── module-1/
    │   ├── 1.1_prompting.mjs
    │   ├── 1.1_foundational_models.mjs
    │   ├── 1.2_tools.mjs
    │   ├── 1.2_web_search.mjs
    │   ├── 1.3_memory.mjs
    │   ├── 1.4_multimodal_messages.mjs
    │   └── 1.5_personal_chef.mjs
    ├── module-2/
    │   ├── 2.1_mcp.mjs
    │   ├── 2.1_travel_agent.mjs
    │   ├── 2.2_state.mjs
    │   ├── 2.2_runtime_context.mjs
    │   ├── 2.3_multi_agent.mjs
    │   └── 2.4_wedding_planners.mjs
    └── module-3/
        ├── 3.2_managing_messages.mjs
        ├── 3.3_hitl.mjs
        ├── 3.4_dynamic_prompts.mjs
        ├── 3.4_dynamic_models.mjs
        ├── 3.4_dynamic_tools.mjs
        └── 3.5_email_agent.mjs
```

---

## Python ↔ JavaScript API mapping

| Python | JavaScript |
|--------|-----------|
| `from langchain.agents import create_agent` | `import { createAgent } from "langchain"` |
| `from langchain.tools import tool` | `import { tool } from "langchain"` |
| `from langchain.agents.middleware import SummarizationMiddleware` | `import { summarizationMiddleware } from "langchain"` |
| `from langchain.agents.middleware import HumanInTheLoopMiddleware` | `import { humanInTheLoopMiddleware } from "langchain"` |
| `from langchain.agents.middleware import wrap_model_call, dynamic_prompt` | `import { createMiddleware } from "langchain"` (use `wrapModelCall` hook) |
| `from langgraph.checkpoint.memory import InMemorySaver` | `import { MemorySaver } from "@langchain/langgraph"` |
| `from langgraph.types import Command` | `import { Command } from "@langchain/langgraph"` |
| `from langchain_mcp_adapters.client import MultiServerMCPClient` | `import { MultiServerMCPClient } from "@langchain/mcp-adapters"` |
| `from tavily import TavilyClient` | `import { tavily } from "@tavily/core"` |
| `from langchain.agents import AgentState` (subclass) | `new StateSchema({ ... })` from `@langchain/langgraph` |
| `HumanMessage(content=...)` | `{ role: "user", content: ... }` (plain object) |
| `agent.invoke({"messages": [...]}, config)` | `agent.invoke({ messages: [...] }, config)` |
| `response["messages"][-1].content` | `response.messages.at(-1).content` |

/**
 * Module 2 – Lesson 2.4: Project – Wedding Planner (multi-agent)
 *
 * Covers:
 *  - Multi-agent orchestration with custom state
 *  - Specialist sub-agents: travel, venue, playlist
 *  - Coordinator agent delegating via state-reading tools
 *  - Tavily web search, remote MCP (kiwi.com flights), sqlite playlist DB
 *
 * Note: The flight MCP server (https://mcp.kiwi.com) and Chinook DB must be
 * accessible. The Chinook SQLite file is expected at:
 *   notebooks/module-2/resources/Chinook.db  (relative to repo root)
 */

import { requireEnv } from "../../shared/env.mjs";
import { createAgent, tool, ToolMessage } from "langchain";
import { StateSchema, MemorySaver, Command } from "@langchain/langgraph";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { tavily } from "@tavily/core";
import { z } from "zod";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = resolve(__dirname, "../../../../notebooks/module-2/resources/Chinook.db");

const tavilyClient = tavily({ apiKey: requireEnv("TAVILY_API_KEY") });

// ── State ──────────────────────────────────────────────────────────────────

const WeddingState = new StateSchema({
  origin: z.string().optional(),
  destination: z.string().optional(),
  guest_count: z.string().optional(),
  genre: z.string().optional(),
});

// ── Tools ──────────────────────────────────────────────────────────────────

const webSearch = tool(
  async ({ query, search_number, max_search_number }) => {
    if (search_number > max_search_number) {
      return { message: "Search limit reached. Please summarize your findings and provide your final answer." };
    }
    try {
      return await tavilyClient.search(query);
    } catch (e) {
      return { error: String(e) };
    }
  },
  {
    name: "web_search",
    description:
      "Search the web for information. Track search count via search_number (starting at 1) and max_search_number.",
    schema: z.object({
      query: z.string(),
      search_number: z.number().int(),
      max_search_number: z.number().int(),
    }),
  }
);

const queryPlaylistDb = tool(
  ({ query }) => {
    try {
      const db = new Database(dbPath, { readonly: true });
      const stmt = db.prepare(query);
      const rows = stmt.all();
      db.close();
      return JSON.stringify(rows);
    } catch (e) {
      return `Error querying database: ${e}`;
    }
  },
  {
    name: "query_playlist_db",
    description: "Query the database for playlist information",
    schema: z.object({ query: z.string().describe("SQL query to run against the Chinook database") }),
  }
);

// ── Flight MCP client ──────────────────────────────────────────────────────

const mcpClient = new MultiServerMCPClient({
  travel_server: {
    transport: "streamable_http",
    url: "https://mcp.kiwi.com",
  },
});

const flightTools = await mcpClient.getTools();

// ── Subagents ──────────────────────────────────────────────────────────────

const travelAgent = createAgent({
  model: "gpt-5-nano",
  tools: flightTools,
  systemPrompt: `You are a travel agent. Search for flights to the desired destination wedding location.
You are not allowed to ask any more follow up questions, you must find the best flight options based on:
- Price (lowest, economy class)
- Duration (shortest)
- Date (time of year best for a wedding at this location)
To make things easy, only look for one ticket, one way.
Once you have found the best options, let the user know your shortlist.`,
});

const venueAgent = createAgent({
  model: "gpt-5-nano",
  tools: [webSearch],
  systemPrompt: `You are a venue specialist. Search for venues in the desired location with the desired capacity.
Find the best venue options based on price, capacity, and reviews.
You have a suggested limit of 12 web searches. After 12 searches, summarize the best options found so far.`,
});

const playlistAgent = createAgent({
  model: "gpt-5-nano",
  tools: [queryPlaylistDb],
  systemPrompt: `You are a playlist specialist. Query the sql database and curate the perfect playlist for a wedding given a genre.
Once you have your playlist, calculate the total duration and cost.
This is a SQLite database. Before writing any data queries, first discover the schema.`,
});

// ── Coordinator tools ──────────────────────────────────────────────────────

const updateState = tool(
  async ({ origin, destination, guest_count, genre }, runtime) => {
    return new Command({
      update: {
        origin,
        destination,
        guest_count,
        genre,
        messages: [
          new ToolMessage({
            content: "Successfully updated state",
            tool_call_id: runtime.toolCall?.id ?? runtime.tool_call_id ?? "",
          }),
        ],
      },
    });
  },
  {
    name: "update_state",
    description:
      "Update the state when you know all values: origin, destination, guest_count, genre. Must be called alone.",
    schema: z.object({
      origin: z.string(),
      destination: z.string(),
      guest_count: z.string(),
      genre: z.string(),
    }),
  }
);

const searchFlights = tool(
  async (_args, runtime) => {
    const origin = runtime.state?.origin;
    const destination = runtime.state?.destination;
    const resp = await travelAgent.invoke({
      messages: [{ role: "user", content: `Find flights from ${origin} to ${destination}` }],
    });
    return resp.messages.at(-1).content;
  },
  {
    name: "search_flights",
    description: "Travel agent searches for flights to the desired destination wedding location.",
    schema: z.object({}),
  }
);

const searchVenues = tool(
  async (_args, runtime) => {
    const destination = runtime.state?.destination;
    const capacity = runtime.state?.guest_count;
    const resp = await venueAgent.invoke({
      messages: [{ role: "user", content: `Find wedding venues in ${destination} for ${capacity} guests` }],
    });
    return resp.messages.at(-1).content;
  },
  {
    name: "search_venues",
    description: "Venue agent chooses the best venue for the given location and capacity.",
    schema: z.object({}),
  }
);

const suggestPlaylist = tool(
  async (_args, runtime) => {
    const genre = runtime.state?.genre;
    const resp = await playlistAgent.invoke({
      messages: [{ role: "user", content: `Find ${genre} tracks for wedding playlist` }],
    });
    return resp.messages.at(-1).content;
  },
  {
    name: "suggest_playlist",
    description: "Playlist agent curates the perfect playlist for the given genre.",
    schema: z.object({}),
  }
);

// ── Coordinator agent ──────────────────────────────────────────────────────

const coordinator = createAgent({
  model: "gpt-5-nano",
  tools: [searchFlights, searchVenues, suggestPlaylist, updateState],
  stateSchema: WeddingState,
  systemPrompt: `You are a wedding coordinator.
First find all the information you need to update the state. When you have the information, update the state.
Once that has completed and returned, delegate the tasks to your specialists for flights, venues, and playlists.
Once you have received their answers, coordinate the perfect wedding.`,
});

const response = await coordinator.invoke(
  {
    messages: [
      {
        role: "user",
        content: "I'm from London and I'd like a wedding in Paris for 100 guests, jazz-genre",
      },
    ],
  },
  { configurable: { recursion_limit: 40 } }
);

console.log("=== Wedding Planner ===");
console.log(response.messages.at(-1).content);

await mcpClient.close();

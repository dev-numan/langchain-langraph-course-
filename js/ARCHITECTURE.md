# Email Draft + Chat Assistant — Architecture

This document describes the multi-agent architecture for the property email draft and conversational assistant system.

**Stack:** LangChain `createAgent()` (powered by LangGraph internally) · Node.js ESM  
**Reference implementation:** [`examples/create_two_sub_agents.template.mjs`](examples/create_two_sub_agents.template.mjs)  
**Flowchart source:** [`examples/email_draft_flowchart.mmd`](examples/email_draft_flowchart.mmd)

---

## High-level overview

| Component | Role |
|-----------|------|
| **Main agent** | Coordinator for pub/sub email and chat messages |
| **Draft Reply sub-agent** | Composes email replies, runs QA, saves to Gmail |
| **Chatbot sub-agent** | Conversational property/scheduling assistant (chat only) |

**Core product rules:**

- **Draft only** — the system never sends email
- **Pub/sub** — auto-draft only when business rules match (lead, scheduling, negotiation)
- **Chat** — conversational AI; never auto-drafts from chat text
- **Draft button** — user explicitly triggers `POST /draft-email` (bypasses main agent)
- **Gmail** — drafts live in Gmail (not our database)
- **Chat memory** — ephemeral (frontend holds history; gone on page refresh)

---

## Architecture diagram

```mermaid
flowchart TD
    subgraph EmailDraftFlow["Email Draft Flowchart"]

        subgraph Ingress["Ingress"]
            PS["Pub/Sub new email"]
            CH["Chat message"]
            BTN["User clicks Draft Email button"]
        end

        subgraph MainAgent["Main agent"]
            MA["Evaluate source + rules / intent"]
        end

        subgraph SubAgents["Sub-agents"]
            DR["Draft Reply agent"]
            CB["Chatbot agent"]
        end

        subgraph Tools["Draft Reply tools"]
            PS_TOOL["property_search"]
            CS_TOOL["calendar_search"]
            QA["qa_composed_email"]
            INJ["inject_reply — pub/sub → Gmail thread"]
            GD["create_gmail_draft — button path"]
        end

        STOP["Stop"]
        DRAFT_API["POST /draft-email"]

        subgraph UI[" "]
            GMAIL["Email thread in Gmail/UI"]
        end

        PS --> MA
        CH --> MA

        MA -->|"pub/sub + rules match"| DR
        MA -->|"pub/sub + no match"| STOP
        MA -->|"chat"| CB

        BTN --> DRAFT_API
        DRAFT_API --> DR

        DR --> PS_TOOL
        DR --> CS_TOOL
        DR --> QA
        QA -->|"pass"| INJ
        QA -->|"pass"| GD
        INJ --> GMAIL
        GD --> GMAIL

        CB --> PS_TOOL
        CB --> CS_TOOL
    end
```

---

## Three ingress paths

### 1. Pub/Sub email (auto-draft path)

```
New email arrives (pub/sub)
  → classify: lead | scheduling | negotiation | none
  → NO match  → STOP (no agent work)
  → MATCH     → Main agent
              → Draft Reply sub-agent
              → property_search / calendar_search (if needed)
              → compose reply
              → qa_composed_email
              → QA pass → inject_reply → Gmail thread
              → QA fail → revise and re-run QA
```

| Step | Who |
|------|-----|
| Rule classification | Code (`classifyEmail`) or LLM classifier (optional upgrade) |
| Orchestration | Main agent |
| Drafting + QA + inject | Draft Reply sub-agent |
| Storage | Gmail thread (inject) |

### 2. Chat message (conversational path)

```
User sends chat message
  → Main agent
  → Chatbot sub-agent (always — even if user says "draft email")
  → property_search / calendar_search (if needed)
  → natural reply in chat panel
  → UI shows "Draft Email" button
  → NEVER auto-draft from chat text
```

| Step | Who |
|------|-----|
| Routing | Main agent → Chatbot |
| Conversation | Chatbot sub-agent (flexible, broker-like tone) |
| Drafting | **Not from chat** — user must click button |

Chat history lives in **frontend state only** (ephemeral — cleared on page refresh).

### 3. Draft Email button (manual draft path)

```
User clicks "Draft Email"
  → POST /draft-email { gmailThreadId }
  → skips Main agent
  → load email from Gmail API (not our DB)
  → Draft Reply sub-agent
  → property_search / calendar_search (if needed)
  → compose reply
  → qa_composed_email
  → QA pass → create_gmail_draft → Gmail
```

If a draft **already exists** (e.g. from pub/sub), return it — do not re-read Gmail or re-run the agent.

| Step | Who |
|------|-----|
| Trigger | User button click |
| API | `POST /draft-email` (direct) |
| Email context | Gmail API by `gmailThreadId` |
| Storage | Gmail draft |

---

## Agents

### Main agent (coordinator)

- **Ingress:** Pub/sub email, chat message
- **Tools:** `call_draft_reply_agent`, `call_chatbot_agent`
- **Does NOT handle:** Draft button (direct API)

**Responsibilities:**

| Source | Action |
|--------|--------|
| `pubsub` + category match | Call Draft Reply sub-agent |
| `pubsub` + no match | Stop — do nothing |
| `chat` | Call Chatbot sub-agent only |

### Draft Reply sub-agent

- **Ingress:** Via main agent (pub/sub) or direct API (button)
- **Tools:** `property_search`, `calendar_search`, `qa_composed_email`, `inject_reply`, `create_gmail_draft`

**Workflow (always):**

```
1. property_search / calendar_search  (if needed)
2. Compose email (to, subject, body)
3. qa_composed_email
4. If QA fails → revise → QA again
5. If QA passes:
   - Pub/sub  → inject_reply
   - Button   → create_gmail_draft
```

### Chatbot sub-agent

- **Ingress:** Via main agent (chat only)
- **Tools:** `property_search`, `calendar_search` only
- **No draft tools** — never injects or creates Gmail drafts

---

## Tools (7 total)

| Tool | Agent | Purpose |
|------|-------|---------|
| `property_search` | Draft Reply, Chatbot | Search property listings |
| `calendar_search` | Draft Reply, Chatbot | Check viewing / scheduling slots |
| `qa_composed_email` | Draft Reply | Validate composed email before save |
| `inject_reply` | Draft Reply | Pub/sub path — inject into Gmail thread |
| `create_gmail_draft` | Draft Reply | Button path — save draft in Gmail |
| `call_draft_reply_agent` | Main agent | Wrapper — invokes Draft Reply sub-agent |
| `call_chatbot_agent` | Main agent | Wrapper — invokes Chatbot sub-agent |

**Not tools (code / API):**

- `classifyEmail()` — pub/sub business rules
- `POST /draft-email` — HTTP handler
- Gmail `getThread()` — fetch email context

---

## System prompts (3)

| # | Agent | Focus |
|---|-------|-------|
| 1 | Main agent | Route by source; pub/sub → draft or skip; chat → chatbot only |
| 2 | Draft Reply | Search → compose → QA → inject or create_gmail_draft; never send |
| 3 | Chatbot | Conversational property assistant; no drafting; point to Draft Email button |

Plus short **tool descriptions** on each `tool()` (not full prompts).

---

## Pub/sub business rules

Only auto-draft when the inbound email matches:

| Category | Example |
|----------|---------|
| **Lead** | "Is the 2-bed on Oak Street available?" |
| **Scheduling** | "Can we schedule a viewing Saturday?" |
| **Negotiation** | "Would you accept $450k?" |

No match → **stop** (no draft, no agent call).

> **Note:** Classification is currently keyword-based in code. Can be upgraded to an LLM classifier for more flexible matching while keeping the same categories.

---

## Rule-based vs conversational

| Area | Approach | User-facing? |
|------|----------|--------------|
| Pub/sub email filter | Rules / classifier | No — backend only |
| Chat assistant | Conversational LLM | **Yes** — must feel natural |
| Draft writing | LLM composition | Yes — broker-like tone |
| Draft button | Explicit user action | Yes — user control |
| Routing (pub/sub vs chat) | Main agent + code | No |

The **chatbot must stay flexible and conversational** — not a rigid decision tree. Rules apply to **when** to auto-draft inbound email, not to how the broker talks to the user in chat.

---

## API endpoints

```http
# Chat — goes through Main agent → Chatbot
POST /chat
{ "threadId": "...", "message": "..." }

# Draft button — direct to Draft Reply sub-agent (no Main agent)
POST /draft-email
{ "gmailThreadId": "..." }

# Pub/sub — internal worker (not a public REST endpoint)
onEmailReceived(email)
```

---

## Execution flow (pub/sub example)

```
1. onEmailReceived(email)
2. classifyEmail() → "lead"
3. mainAgent.invoke({ source: "pubsub", category: "lead", ... })
4. Main agent calls call_draft_reply_agent (tool)
5.   draftReplySubAgent.invoke() runs internally:
6.     property_search → calendar_search → compose
7.     qa_composed_email → pass
8.     inject_reply → Gmail
9. Tool result returns to Main agent
10. Main agent writes final message
11. invoke() completes — done
```

The real work (inject) happens inside the Draft Reply sub-agent. Control briefly returns to the Main agent, then execution stops.

---

## LangChain vs LangGraph

| Layer | Package | Usage |
|-------|---------|-------|
| Agents + tools | `langchain` | `createAgent()`, `tool()` |
| Memory (optional) | `@langchain/langgraph` | `MemorySaver`, `SqliteSaver` |
| Custom graphs | `@langchain/langgraph` | Not needed for this architecture |

`createAgent()` builds the agent ↔ tools loop internally — no manual `addNode` / `addEdge` required.

---

## What we explicitly do NOT do

- Send email from the system
- Auto-draft from chat text (even if user says "draft an email")
- Store drafts in our database (Gmail is source of truth)
- Route draft button through Main agent
- Persist chat on server (ephemeral frontend session)

---

## File map

| File | Purpose |
|------|---------|
| [`examples/create_two_sub_agents.template.mjs`](examples/create_two_sub_agents.template.mjs) | Main agent + sub-agents implementation |
| [`examples/email_draft_flowchart.mmd`](examples/email_draft_flowchart.mmd) | Mermaid flowchart (paste into [mermaid.live](https://mermaid.live)) |
| [`examples/multi_agent_router.template.mjs`](examples/multi_agent_router.template.mjs) | Simpler router demo (no LangChain agents) |
| [`lessons/module-3/3.6_email_draft_feedback.mjs`](lessons/module-3/3.6_email_draft_feedback.mjs) | Draft + like/dislike feedback pattern |

---

## Run the template

```bash
cd js
npm run example:two-sub-agents              # demo (no LLM)
DRY_RUN=false npm run example:two-sub-agents  # real agents
```

---

## Summary

```
Pub/Sub  → rules → Main agent → Draft Reply → QA → inject_reply → Gmail
Chat     → Main agent → Chatbot (conversational) + Draft Email button in UI
Button   → POST /draft-email → Draft Reply → QA → create_gmail_draft → Gmail

3 agents · 7 tools · 3 system prompts · never send
```

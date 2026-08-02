/**
 * TEMPLATE: Main agent + two sub-agents (Draft Reply + Chatbot)
 *
 * Architecture (see email_draft_flowchart.mmd):
 *
 *   Pub/Sub email  ──► Main agent ──► rules match? ──► Draft Reply ──► inject_reply → Gmail
 *   Chat message   ──► Main agent ──► Chatbot (property_search, calendar_search)
 *   Draft button   ──► POST /draft-email (direct) ──► Gmail draft (skips main agent)
 *
 * Run (console demo, no LLM):
 *   npm run example:two-sub-agents
 *
 * Run (real LLM — needs OPENAI_API_KEY):
 *   DRY_RUN=false npm run example:two-sub-agents
 */

import "../shared/env.mjs";
import { createAgent, tool } from "langchain";
import { z } from "zod";

const DRY_RUN = process.env.DRY_RUN !== "false";

// =============================================================================
// RULES (pub/sub — main agent uses these to decide draft or stop)
// =============================================================================

/** @typedef {"lead" | "scheduling" | "negotiation"} EmailCategory */

function classifyEmail(email) {
  const text = `${email.subject ?? ""} ${email.body ?? ""}`.toLowerCase();

  if (/available|interested in|looking for|property|bedroom|listing|view the|tour/.test(text)) {
    return "lead";
  }
  if (/schedule|viewing|appointment|meet|saturday|sunday|monday|tuesday|wednesday|thursday|friday|time slot|calendar/.test(text)) {
    return "scheduling";
  }
  if (/\boffer\b|\bprice\b|negotiat|\$|counter|lower|\baccept\b|\bdeal\b|\bterms\b/.test(text)) {
    return "negotiation";
  }

  return null;
}

// =============================================================================
// STUBS — replace with real Gmail / property / calendar APIs
// =============================================================================

const gmailStub = {
  /** @param {string} gmailThreadId */
  async getThread(gmailThreadId) {
    return {
      gmailThreadId,
      from: "jane@example.com",
      subject: "Viewing on Saturday?",
      body: "Hi, is Villa 234 in Dallas available? Can we schedule a viewing Saturday?",
    };
  },

  async createDraft({ gmailThreadId, to, subject, body }) {
    console.log(`  [Gmail] createDraft thread=${gmailThreadId}`);
    console.log(`    To: ${to}\n    Subject: ${subject}\n    Body: ${body.slice(0, 80)}...`);
    return { gmailDraftId: `draft-${gmailThreadId}`, to, subject, body };
  },

  async injectReply({ gmailThreadId, to, subject, body }) {
    console.log(`  [Gmail] inject_reply → thread ${gmailThreadId}`);
    return { injected: true, gmailThreadId, to, subject, body };
  },
};

// =============================================================================
// SHARED TOOLS
// =============================================================================

const propertySearch = tool(
  async ({ query }) => {
    return JSON.stringify([
      { id: "villa-234", name: "Villa 234", location: "Dallas, TX", beds: 4, price: "$850,000" },
    ]);
  },
  {
    name: "property_search",
    description: "Search available properties by location or keywords",
    schema: z.object({ query: z.string() }),
  }
);

const calendarSearch = tool(
  async ({ date }) => {
    return JSON.stringify([
      { start: `${date}T14:00:00`, end: `${date}T15:00:00`, available: true },
    ]);
  },
  {
    name: "calendar_search",
    description: "Check available viewing slots on a given date",
    schema: z.object({ date: z.string() }),
  }
);

const sharedTools = [propertySearch, calendarSearch];

// =============================================================================
// DRAFT REPLY SUB-AGENT — property_search, calendar_search, inject_reply
// =============================================================================

const injectReply = tool(
  async ({ gmailThreadId, to, subject, body }) => {
    const result = await gmailStub.injectReply({ gmailThreadId, to, subject, body });
    return JSON.stringify(result);
  },
  {
    name: "inject_reply",
    description:
      "Inject draft reply into Gmail thread. Use ONLY for pub/sub auto-draft (source=pubsub).",
    schema: z.object({
      gmailThreadId: z.string(),
      to: z.string(),
      subject: z.string(),
      body: z.string(),
    }),
  }
);

const draftReplySubAgent = createAgent({
  model: "gpt-5-nano",
  tools: [...sharedTools, injectReply],
  systemPrompt: `You are the Draft Reply specialist.
- Use property_search and calendar_search when the email needs property or scheduling context.
- For pub/sub emails: write a reply and save with inject_reply (never send).
- Never send email — draft/inject only.`,
});

// =============================================================================
// CHATBOT SUB-AGENT — property_search, calendar_search only (no draft tools)
// =============================================================================

const chatbotSubAgent = createAgent({
  model: "gpt-5-nano",
  tools: sharedTools,
  systemPrompt: `You are the Chatbot assistant for live chat.
- Answer property and scheduling questions using property_search and calendar_search.
- Do NOT draft emails. If user asks to draft, tell them to click the "Draft Email" button.
- Chat is ephemeral — never inject into Gmail from chat.`,
});

// =============================================================================
// WRAP SUB-AGENTS AS TOOLS FOR MAIN AGENT
// =============================================================================

const callDraftReplyAgent = tool(
  async ({ emailContext, gmailThreadId, category }) => {
    const response = await draftReplySubAgent.invoke({
      messages: [
        {
          role: "user",
          content: `Category: ${category}\nGmail thread: ${gmailThreadId}\n\nDraft and inject reply:\n\n${emailContext}`,
        },
      ],
    });
    return response.messages.at(-1).content;
  },
  {
    name: "call_draft_reply_agent",
    description:
      "Call when pub/sub email matches lead, scheduling, or negotiation rules. Drafts and injects into Gmail thread.",
    schema: z.object({
      emailContext: z.string(),
      gmailThreadId: z.string(),
      category: z.enum(["lead", "scheduling", "negotiation"]),
    }),
  }
);

const callChatbotAgent = tool(
  async ({ message }) => {
    const response = await chatbotSubAgent.invoke({
      messages: [{ role: "user", content: message }],
    });
    return response.messages.at(-1).content;
  },
  {
    name: "call_chatbot_agent",
    description:
      "Call for chat messages: property questions, scheduling, general conversation. Never drafts email.",
    schema: z.object({
      message: z.string(),
    }),
  }
);

// =============================================================================
// MAIN AGENT — coordinator (pub/sub + chat only)
// =============================================================================

const mainAgent = createAgent({
  model: "gpt-5-nano",
  tools: [callDraftReplyAgent, callChatbotAgent],
  systemPrompt: `You are the main coordinator. Route based on source in the user payload.

PUB/SUB (source=pubsub):
- Payload includes pre-evaluated category: lead, scheduling, or negotiation.
- If category is present → call_draft_reply_agent with emailContext, gmailThreadId, category.
- If category is "none" or missing → respond "skip" and do nothing.

CHAT (source=chat):
- Always call_chatbot_agent with the user's message.
- Never call draft agent from chat — user must click Draft Email button.

Never send email. Draft/inject only for pub/sub.`,
});

// =============================================================================
// INGRESS — pub/sub and chat → main agent
// =============================================================================

/**
 * Pub/Sub: code classifies rules first, then main agent orchestrates draft.
 */
async function onEmailReceived(email) {
  console.log("\n=== INGRESS: Pub/Sub email ===");

  const category = classifyEmail(email);

  if (!category) {
    console.log("  [Rules] NO MATCH → stop (main agent not called)");
    return { action: "skip", reason: "no_rule_match" };
  }

  console.log(`  [Rules] MATCH → ${category} → Main agent → Draft Reply`);

  if (DRY_RUN) {
    console.log("  [DRY_RUN] would invoke mainAgent with source=pubsub");
    return { action: "draft", category, dryRun: true };
  }

  const emailContext = `From: ${email.from}\nSubject: ${email.subject}\n\n${email.body}`;
  const payload = JSON.stringify({
    source: "pubsub",
    category,
    gmailThreadId: email.gmailThreadId,
    emailContext,
  });

  const result = await mainAgent.invoke({
    messages: [{ role: "user", content: payload }],
  });

  return { action: "draft", category, response: result.messages.at(-1).content };
}

/**
 * Chat: always through main agent → chatbot.
 */
async function onChatMessage({ message, threadId }) {
  console.log("\n=== INGRESS: Chat message ===");
  console.log("  [Router] → Main agent → Chatbot");

  if (DRY_RUN) {
    console.log(`  [DRY_RUN] message: ${message}`);
    console.log('  [UI] show "Draft Email" button (chat never auto-drafts)');
    return {
      action: "chat",
      uiActions: [{ type: "show_draft_email_button", label: "Draft Email" }],
      dryRun: true,
    };
  }

  const payload = JSON.stringify({ source: "chat", message, threadId });

  const result = await mainAgent.invoke({
    messages: [{ role: "user", content: payload }],
  });

  return {
    action: "chat",
    response: result.messages.at(-1).content,
    uiActions: [{ type: "show_draft_email_button", label: "Draft Email" }],
  };
}

// =============================================================================
// INGRESS — Draft button → POST /draft-email (direct, skips main agent)
// =============================================================================

/**
 * POST /draft-email { gmailThreadId }
 * Fetches Gmail thread once, runs Draft agent, creates Gmail draft.
 * Skips main agent. If draft already exists, return it (no re-read).
 */
async function postDraftEmail({ gmailThreadId, existingDraft = null }) {
  console.log("\n=== INGRESS: POST /draft-email (direct — no main agent) ===");

  if (existingDraft) {
    console.log("  [Cache] draft already exists → return without re-running agent");
    return { action: "draft_exists", draft: existingDraft };
  }

  const thread = await gmailStub.getThread(gmailThreadId);
  console.log(`  [Gmail] loaded thread ${gmailThreadId}`);

  if (DRY_RUN) {
    const draft = {
      to: thread.from,
      subject: `Re: ${thread.subject}`,
      body: "<DRY_RUN: LLM would draft reply with property/calendar context>",
    };
    await gmailStub.createDraft({ gmailThreadId, ...draft });
    return { action: "draft_created", draft };
  }

  const emailContext = `From: ${thread.from}\nSubject: ${thread.subject}\n\n${thread.body}`;

  const agentResult = await draftReplySubAgent.invoke({
    messages: [
      {
        role: "user",
        content: `Create a Gmail draft (do NOT inject). Thread: ${gmailThreadId}\n\n${emailContext}`,
      },
    ],
  });

  // TODO: parse agent output → create_gmail_draft tool in production
  const draft = {
    to: thread.from,
    subject: `Re: ${thread.subject}`,
    body: agentResult.messages.at(-1).content,
  };

  await gmailStub.createDraft({ gmailThreadId, ...draft });
  return { action: "draft_created", draft };
}

// =============================================================================
// DEMO
// =============================================================================

async function runDemo() {
  console.log("Main agent + two sub-agents architecture\n");
  console.log("  Pub/Sub  → rules → Main agent → Draft Reply → inject_reply");
  console.log("  Chat     → Main agent → Chatbot");
  console.log("  Button   → POST /draft-email → Gmail draft (no main agent)\n");

  await onEmailReceived({
    gmailThreadId: "gmail-thread-42",
    from: "jane@example.com",
    subject: "Viewing on Saturday?",
    body: "Hi, is Villa 234 in Dallas available? Can we schedule a viewing Saturday?",
  });

  await onEmailReceived({
    gmailThreadId: "gmail-thread-99",
    from: "newsletter@spam.com",
    subject: "Weekly newsletter",
    body: "Check out our latest office supplies!",
  });

  await onChatMessage({
    threadId: "chat-session-1",
    message: "What properties do you have near downtown?",
  });

  await onChatMessage({
    threadId: "chat-session-1",
    message: "Draft an email about Villa 234 for this thread",
  });

  await postDraftEmail({ gmailThreadId: "gmail-thread-42" });

  console.log("\n--- Done ---");
  if (DRY_RUN) {
    console.log("Set DRY_RUN=false to run real LLM invocations.\n");
  }
}

runDemo();

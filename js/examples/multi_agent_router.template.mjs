/**
 * TEMPLATE: Multi-agent architecture — Draft Reply + Chat Assistant
 *
 * ARCHITECTURE — see email_draft_flowchart.mmd (or paste in https://mermaid.live)
 *
 * Run:
 *   npm run example:router-template
 */

// =============================================================================
// 1. EMAIL RULES GATE (pub/sub only — draft if match, otherwise skip)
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
// 2. SHARED TOOLS (stubs)
// =============================================================================

const sharedTools = {
  async propertySearch(input) {
    return { stub: true, tool: "property_search", input, results: [] };
  },
  async calendarSearch(input) {
    return { stub: true, tool: "calendar_search", input, slots: [] };
  },
};

// =============================================================================
// 3. SUB-AGENT: DRAFT REPLY (only path that creates email drafts)
// =============================================================================

async function draftReplySubAgent(payload) {
  console.log("  [DraftReplyAgent]");
  console.log(`    trigger: ${payload.trigger ?? "unknown"}`);
  console.log(`    category: ${payload.category ?? "n/a"}`);
  console.log(`    from: ${payload.from ?? "n/a"} | subject: ${payload.subject ?? "n/a"}`);

  const draft = {
    to: payload.from ?? payload.replyTo,
    subject: payload.subject ? `Re: ${payload.subject}` : "Draft",
    body: "<TODO: LLM draft using property + calendar context>",
  };

  return { type: "draft", draft };
}

// =============================================================================
// 4. SUB-AGENT: AI ASSISTANT (chat only — NO drafting, NO sending)
// =============================================================================

/**
 * Even if user says "draft an email" — assistant only replies in chat.
 * UI shows a "Draft Email" button; drafting happens only when user clicks it.
 */
async function assistantSubAgent(payload) {
  console.log("  [AssistantAgent]");
  console.log(`    message: ${payload.message}`);

  return {
    type: "chat_reply",
    content: "<TODO: LLM reply — may use property_search, never drafts email>",
    // Frontend renders this action — not triggered by chat text alone
    uiActions: [{ type: "show_draft_email_button", label: "Draft Email" }],
  };
}

// =============================================================================
// 5. INGRESS: Pub/sub (ONLY auto-draft path)
// =============================================================================

async function onEmailReceived(rawEmail) {
  console.log("\n=== INGRESS: Pub/Sub email ===");

  const category = classifyEmail(rawEmail);

  if (!category) {
    console.log("  [RulesGate] NO MATCH — skipping draft");
    return { drafted: false, reason: "no_rule_match" };
  }

  console.log(`  [RulesGate] MATCH → ${category} → AUTO-DRAFT`);

  const result = await draftReplySubAgent({
    ...rawEmail,
    category,
    trigger: "pubsub_auto",
    threadId: rawEmail.threadId ?? `email-${rawEmail.messageId}`,
  });

  console.log("  [UI] auto-draft pushed to thread");
  return { drafted: true, category, ...result };
}

// =============================================================================
// 6. INGRESS: Chat (assistant only — never auto-draft)
// =============================================================================

async function onChatMessage(rawChat) {
  console.log("\n=== INGRESS: Chat message ===");
  console.log("  [Router] always → AssistantAgent (no auto-draft from chat text)");

  // Even "draft an email for this thread..." goes to assistant — replies in chat only
  return assistantSubAgent({
    customerId: rawChat.customerId,
    threadId: rawChat.threadId,
    message: rawChat.message ?? "",
    threadContext: rawChat.threadContext,
  });
}

// =============================================================================
// 7. INGRESS: User clicks "Draft Email" button (manual draft from assistant UI)
// =============================================================================

async function onDraftEmailButtonClick(payload) {
  console.log("\n=== INGRESS: Draft Email button click ===");
  console.log("  [Router] user action → DraftReplyAgent");

  const result = await draftReplySubAgent({
    ...payload,
    trigger: "user_button",
    category: "manual",
  });

  console.log("  [UI] draft card shown for proofreading");
  return result;
}

// =============================================================================
// 8. DEMO
// =============================================================================

async function runDemo() {
  console.log("Multi-agent architecture demo\n");

  // ONLY auto-draft path: pub/sub + rules match
  await onEmailReceived({
    messageId: "email-001",
    from: "jane@example.com",
    subject: "Viewing on Saturday?",
    body: "Hi, is Villa 234 in Dallas available? Can we schedule a viewing Saturday?",
    threadId: "thread-42",
  });

  await onEmailReceived({
    messageId: "email-002",
    from: "newsletter@spam.com",
    subject: "Weekly newsletter",
    body: "Check out our latest deals on office supplies!",
    threadId: "thread-99",
  });

  // Chat: property question → assistant only
  await onChatMessage({
    customerId: "cust-42",
    threadId: "thread-42",
    message: "What properties do you have near downtown?",
  });

  // Chat: user TYPES "draft email" → still assistant only, shows button
  const chatWithDraftAsk = await onChatMessage({
    customerId: "cust-42",
    threadId: "thread-42",
    message:
      "Draft an email for this thread and tell him about Villa 234 in Dallas",
    threadContext: "Jane asked about Saturday viewing",
    replyTo: "jane@example.com",
    subject: "Viewing on Saturday?",
  });
  console.log("  [UI] assistant uiActions:", chatWithDraftAsk.uiActions);

  // User CLICKS "Draft Email" button → now draft agent runs
  await onDraftEmailButtonClick({
    threadId: "thread-42",
    replyTo: "jane@example.com",
    subject: "Viewing on Saturday?",
    threadContext: "Jane asked about Saturday viewing",
    chatContext: chatWithDraftAsk.content,
    propertyHint: "Villa 234 Dallas",
  });

  console.log("\n--- Done. Auto-draft = pub/sub only. Chat draft = button only. ---\n");
}

runDemo();

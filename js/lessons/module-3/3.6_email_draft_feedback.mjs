

import "../../shared/env.mjs";
import { createAgent, tool, ToolMessage } from "langchain";
import { StateSchema, MemorySaver, Command } from "@langchain/langgraph";
import { z } from "zod";

// ── State: track draft + feedback history across turns ─────────────────────

const EmailDraftState = new StateSchema({
  latest_draft: z
    .object({
      to: z.string(),
      subject: z.string(),
      body: z.string(),
    })
    .optional(),
  feedback_history: z
    .array(
      z.object({
        rating: z.enum(["like", "dislike"]),
        comment: z.string().optional(),
        draft_subject: z.string().optional(),
      })
    )
    .default([]),
  approved: z.boolean().default(false),
});

// ── Tool: save email draft to state (does NOT send) ───────────────────────

const draftEmail = tool(
  async ({ to, subject, body }, runtime) => {
    return new Command({
      update: {
        latest_draft: { to, subject, body },
        approved: false,
        messages: [
          new ToolMessage({
            content: `Draft saved for ${to} — subject: "${subject}"`,
            tool_call_id: runtime.toolCall?.id ?? "",
          }),
        ],
      },
    });
  },
  {
    name: "draft_email",
    description:
      "Save an email draft for user review. Use this instead of sending. Always call this when producing a new or revised draft.",
    schema: z.object({
      to: z.string().describe("Recipient email address"),
      subject: z.string().describe("Email subject line"),
      body: z.string().describe("Full email body text"),
    }),
  }
);

// ── Tool: record like/dislike from the user ───────────────────────────────

const recordFeedback = tool(
  async ({ rating, comment }, runtime) => {
    const draft = runtime.state?.latest_draft;
    const entry = {
      rating,
      comment: comment ?? "",
      draft_subject: draft?.subject,
    };

    return new Command({
      update: {
        approved: rating === "like",
        feedback_history: [entry],
        messages: [
          new ToolMessage({
            content:
              rating === "like"
                ? "User liked the draft. It is approved."
                : `User disliked the draft. Feedback: ${comment || "(no comment)"}`,
            tool_call_id: runtime.toolCall?.id ?? "",
          }),
        ],
      },
    });
  },
  {
    name: "record_feedback",
    description:
      "Record user feedback after they review a draft. rating must be 'like' or 'dislike'. On dislike, include comment explaining what to improve.",
    schema: z.object({
      rating: z.enum(["like", "dislike"]),
      comment: z.string().optional().describe("Required when rating is dislike"),
    }),
  }
);

// ── Agent ──────────────────────────────────────────────────────────────────

const agent = createAgent({
  model: "gpt-5-nano",
  tools: [draftEmail, recordFeedback],
  checkpointer: new MemorySaver(),
  stateSchema: EmailDraftState,
  systemPrompt: `You are an email writing assistant.

Rules:
- When asked to write or revise an email, call draft_email with the full draft.
- Never claim an email was sent — you only draft.
- When the user gives feedback (like/dislike), call record_feedback first.
- On dislike: read their comment carefully, then call draft_email again with an improved version.
- On like: confirm the draft is approved and summarize the final version.
- Keep revisions focused on the feedback (tone, length, clarity, etc.).`,
});

const THREAD_ID = "email-draft-demo";
const config = { configurable: { thread_id: THREAD_ID } };

// ── Helpers (wire these to your UI buttons in a real app) ───────────────────

function printDraft(state) {
  const draft = state?.latest_draft;
  if (!draft) {
    console.log("(no draft in state yet)");
    return;
  }
  console.log("\n--- EMAIL DRAFT ---");
  console.log(`To:      ${draft.to}`);
  console.log(`Subject: ${draft.subject}`);
  console.log(`Body:\n${draft.body}`);
  console.log("-------------------\n");
}

async function askAgent(userMessage) {
  const result = await agent.invoke(
    { messages: [{ role: "user", content: userMessage }] },
    config
  );
  console.log(result.messages.at(-1).content);
  return result;
}

/** Simulate 👍 / 👎 buttons in your UI */
async function submitFeedback(rating, comment = "") {
  const emoji = rating === "like" ? "👍" : "👎";
  const message =
    rating === "like"
      ? `${emoji} I like this draft. Please record my approval.`
      : `${emoji} I dislike this draft. Please record my feedback and revise. Comment: ${comment}`;

  console.log(`\n>>> User feedback: ${emoji} ${comment || "(approved)"}`);
  return askAgent(message);
}

// ── Demo flow ──────────────────────────────────────────────────────────────

console.log("=== Step 1: Request initial draft ===\n");

const step1 = await askAgent(
  `Draft a reply to jane@example.com. She asked to grab coffee next week.
   Subject should be "Re: Coffee next week". Keep it friendly but professional.`
);

printDraft(step1);

console.log("=== Step 2: User dislikes → agent revises ===\n");

const step2 = await submitFeedback(
  "dislike",
  "Too formal and too long. Make it casual, 2-3 sentences max, and suggest Tuesday or Thursday afternoon."
);

printDraft(step2);

console.log("=== Step 3: User likes the revision ===\n");

const step3 = await submitFeedback("like");

printDraft(step3);
console.log("Approved:", step3.approved);
console.log("Feedback history:", step3.feedback_history);

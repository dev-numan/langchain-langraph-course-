/**
 * Module 3 – Lesson 3.3: Human in the Loop (HITL)
 *
 * Covers:
 *  - humanInTheLoopMiddleware for tool-call approval
 *  - Custom state schema with email field
 *  - Approve / Reject / Edit flows via Command
 */

import "../../shared/env.mjs";
import { createAgent, tool, humanInTheLoopMiddleware } from "langchain";
import { StateSchema, MemorySaver, Command } from "@langchain/langgraph";
import { z } from "zod";

// ── Tools ──────────────────────────────────────────────────────────────────

const readEmail = tool(
  async (_args, runtime) => runtime.state?.email ?? "No email in state.",
  {
    name: "read_email",
    description: "Read an email from the state.",
    schema: z.object({}),
  }
);

const sendEmail = tool(
  async ({ body }) => `Email sent: ${body}`,
  {
    name: "send_email",
    description: "Send a response email with the given body.",
    schema: z.object({ body: z.string() }),
  }
);

// ── State ──────────────────────────────────────────────────────────────────

const EmailState = new StateSchema({
  email: z.string().optional(),
});

// ── HITL middleware ────────────────────────────────────────────────────────

const hitl = humanInTheLoopMiddleware({
  interruptOn: {
    read_email: false,
    send_email: {
      allowedDecisions: ["approve", "edit", "reject"],
      description: "Tool execution requires approval",
    },
  },
});

const agent = createAgent({
  model: "gpt-5-nano",
  tools: [readEmail, sendEmail],
  stateSchema: EmailState,
  checkpointer: new MemorySaver(),
  middleware: [hitl],
});

const config = { configurable: { thread_id: "1" } };

// ── Run until interrupt ────────────────────────────────────────────────────

const r1 = await agent.invoke(
  {
    messages: [
      {
        role: "user",
        content:
          "Please read my email and send a response immediately. Send the reply now in the same thread.",
      },
    ],
    email:
      "Hi Seán, I'm going to be late for our meeting tomorrow. Can we reschedule? Best, John.",
  },
  config
);

console.log("=== HITL – initial run (interrupted) ===");
const interrupted = r1.__interrupt__;
if (interrupted?.length) {
  const pending = interrupted[0].value;
  console.log("Pending action:", pending.actionRequests?.[0]?.name);
  console.log("Body:", pending.actionRequests?.[0]?.args?.body);
} else {
  console.log(r1.messages.at(-1).content);
}

// ── Approve ────────────────────────────────────────────────────────────────

console.log("\n=== Approve ===");
const r2 = await agent.invoke(
  new Command({ resume: { decisions: [{ type: "approve" }] } }),
  config
);
console.log(r2.messages.at(-1).content);

// ── Reject ─────────────────────────────────────────────────────────────────

// Restart conversation in a new thread for reject demo
const config2 = { configurable: { thread_id: "2" } };

await agent.invoke(
  {
    messages: [
      {
        role: "user",
        content:
          "Please read my email and send a response immediately. Send the reply now in the same thread.",
      },
    ],
    email:
      "Hi Seán, I'm going to be late for our meeting tomorrow. Can we reschedule? Best, John.",
  },
  config2
);

console.log("\n=== Reject ===");
const r3 = await agent.invoke(
  new Command({
    resume: {
      decisions: [
        {
          type: "reject",
          message: "No please sign off - Your merciful leader, Seán.",
        },
      ],
    },
  }),
  config2
);
console.log(r3.messages.at(-1).content);

// ── Edit ───────────────────────────────────────────────────────────────────

const config3 = { configurable: { thread_id: "3" } };

await agent.invoke(
  {
    messages: [
      {
        role: "user",
        content:
          "Please read my email and send a response immediately. Send the reply now in the same thread.",
      },
    ],
    email:
      "Hi Seán, I'm going to be late for our meeting tomorrow. Can we reschedule? Best, John.",
  },
  config3
);

console.log("\n=== Edit ===");
const r4 = await agent.invoke(
  new Command({
    resume: {
      decisions: [
        {
          type: "edit",
          editedAction: {
            name: "send_email",
            args: { body: "This is the last straw, you're fired!" },
          },
        },
      ],
    },
  }),
  config3
);
console.log(r4.messages.at(-1).content);


import "../../shared/env.mjs";
import { createAgent, tool, createMiddleware, humanInTheLoopMiddleware } from "langchain";
import { StateSchema, MemorySaver, Command } from "@langchain/langgraph";
import { z } from "zod";

// ── Context ────────────────────────────────────────────────────────────────

const contextSchema = z.object({
  email_address: z.string().default("julie@example.com"),
  password: z.string().default("password123"),
});

// ── State ──────────────────────────────────────────────────────────────────

const { ToolMessage } = await import("@langchain/core/messages");
const { Command: LGCommand } = await import("@langchain/langgraph");

const AuthState = new StateSchema({
  authenticated: z.boolean().default(false),
});

// ── Tools ──────────────────────────────────────────────────────────────────

const checkInbox = tool(
  async () => `
Hi Julie, 
I'm going to be in town next week and was wondering if we could grab a coffee?
- best, Jane (jane@example.com)
`,
  {
    name: "check_inbox",
    description: "Check the inbox for recent emails",
    schema: z.object({}),
  }
);

const sendEmail = tool(
  async ({ to, subject, body }) => `Email sent to ${to} with subject ${subject} and body ${body}`,
  {
    name: "send_email",
    description: "Send a response email",
    schema: z.object({
      to: z.string(),
      subject: z.string(),
      body: z.string(),
    }),
  }
);

const authenticate = tool(
  async ({ email, password }, runtime) => {
    const validEmail = runtime.context?.email_address ?? "julie@example.com";
    const validPassword = runtime.context?.password ?? "password123";
    const success = email === validEmail && password === validPassword;
    return new Command({
      update: {
        authenticated: success,
        messages: [
          new ToolMessage({
            content: success ? "Successfully authenticated" : "Authentication failed",
            tool_call_id: runtime.toolCall?.id ?? runtime.tool_call_id ?? "",
          }),
        ],
      },
    });
  },
  {
    name: "authenticate",
    description: "Authenticate the user with the given email and password",
    schema: z.object({
      email: z.string(),
      password: z.string(),
    }),
  }
);

// ── Dynamic tools middleware ───────────────────────────────────────────────

const dynamicToolCall = createMiddleware({
  name: "DynamicToolCall",
  wrapModelCall: (request, handler) => {
    const authenticated = request.state?.authenticated;
    const tools = authenticated ? [checkInbox, sendEmail] : [authenticate];
    return handler({ ...request, tools });
  },
});

// ── Dynamic prompt middleware ──────────────────────────────────────────────

const dynamicPromptMw = createMiddleware({
  name: "DynamicPrompt",
  wrapModelCall: (request, handler) => {
    const authenticated = request.state?.authenticated;
    const systemPrompt = authenticated
      ? "You are a helpful assistant that can check the inbox and send emails. Your first step after authentication is to check the inbox."
      : "You are a helpful assistant that can authenticate users.";
    return handler({ ...request, systemPrompt });
  },
});

// ── HITL middleware ────────────────────────────────────────────────────────

const hitl = humanInTheLoopMiddleware({
  interruptOn: {
    authenticate: false,
    check_inbox: false,
    send_email: {
      allowedDecisions: ["approve", "edit", "reject"],
    },
  },
});

// ── Agent ──────────────────────────────────────────────────────────────────

const agent = createAgent({
  model: "gpt-5-nano",
  tools: [authenticate, checkInbox, sendEmail],
  checkpointer: new MemorySaver(),
  stateSchema: AuthState,
  contextSchema,
  middleware: [dynamicToolCall, dynamicPromptMw, hitl],
});

const config = { configurable: { thread_id: "1" } };
const context = { email_address: "julie@example.com", password: "password123" };

// ── Turn 1: Authenticate + check inbox ────────────────────────────────────

const r1 = await agent.invoke(
  { messages: [{ role: "user", content: "julie@example.com, password123" }] },
  { ...config, context }
);

console.log("=== Email Agent – turn 1 ===");
console.log(r1.messages.at(-1).content);

// ── Turn 2: Request send ───────────────────────────────────────────────────

const r2 = await agent.invoke(
  { messages: [{ role: "user", content: "any draft is fine. don't check back." }] },
  { ...config, context }
);

console.log("\n=== Turn 2 – interrupted for approval ===");
const interrupt = r2.__interrupt__;
if (interrupt?.length) {
  const pending = interrupt[0].value;
  console.log("Pending send body:", pending.actionRequests?.[0]?.args?.body);
}

// ── Approve ────────────────────────────────────────────────────────────────

console.log("\n=== Approve ===");
const r3 = await agent.invoke(
  new Command({ resume: { decisions: [{ type: "approve" }] } }),
  { ...config, context }
);
console.log(r3.messages.at(-1).content);

/**
 * Module 1 – Lesson 1.4: Multimodal Messages
 *
 * Covers:
 *  - Text-only content arrays
 *  - Image input (base64) via a local PNG file
 *
 * Note: Audio input (gpt-4o-audio-preview) is noted but not run by default
 * as it requires recording hardware. Uncomment the audio section to try it.
 *
 * Usage:
 *   node lessons/module-1/1.4_multimodal_messages.mjs [path/to/image.png]
 */

import "../../shared/env.mjs";
import { createAgent } from "langchain";
import { readFile } from "fs/promises";
import { existsSync } from "fs";

const agent = createAgent({
  model: "gpt-5-nano",
  systemPrompt: "You are a science fiction writer, create a capital city at the users request.",
});

// ── Section 1: Text with content array ────────────────────────────────────

const textResp = await agent.invoke({
  messages: [
    {
      role: "user",
      content: [{ type: "text", text: "What is the capital of The Moon?" }],
    },
  ],
});

console.log("=== Text content array ===");
console.log(textResp.messages.at(-1).content);

// ── Section 2: Image input ─────────────────────────────────────────────────

const imagePath = process.argv[2];

if (imagePath && existsSync(imagePath)) {
  const imgBytes = await readFile(imagePath);
  const imgB64 = imgBytes.toString("base64");

  const imageResp = await agent.invoke({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Tell me about this capital" },
          { type: "image", base64: imgB64, mime_type: "image/png" },
        ],
      },
    ],
  });

  console.log("\n=== Image input ===");
  console.log(imageResp.messages.at(-1).content);
} else {
  console.log(
    "\n=== Image input ===\n(Pass a PNG file path as argument to test image input)\n" +
    "  e.g.  npm run lesson:1.4-multimodal -- /path/to/image.png"
  );
}

// ── Section 3: Audio input (commented out – requires mic hardware) ─────────
//
// import { createAgent } from "langchain";
// const audioAgent = createAgent({ model: "gpt-4o-audio-preview" });
// const aud_b64 = "...base64-encoded-wav...";
// const audioResp = await audioAgent.invoke({
//   messages: [{
//     role: "user",
//     content: [
//       { type: "text", text: "Tell me about this audio file" },
//       { type: "audio", base64: aud_b64, mime_type: "audio/wav" },
//     ],
//   }],
// });
// console.log(audioResp.messages.at(-1).content);

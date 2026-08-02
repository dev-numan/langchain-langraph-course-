import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load .env from the repo root (two directories up from js/shared/)
config({ path: resolve(__dirname, "../../.env") });

export function requireEnv(name) {
  const value = process.env[name];
  if (!value || value.includes("your_") || value.includes("****")) {
    throw new Error(`Missing or placeholder value for environment variable: ${name}`);
  }
  return value;
}

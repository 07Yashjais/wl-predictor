// Imported first by server.ts: loads the repo-root .env before anything reads process.env.
import { config } from "dotenv";
import { fileURLToPath } from "node:url";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });

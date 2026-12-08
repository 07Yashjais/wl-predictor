import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

try {
  process.loadEnvFile(fileURLToPath(new URL("../../.env", import.meta.url)));
} catch {
  /* CI provides env vars directly */
}

export default defineConfig({
  test: {
    globalSetup: ["../../packages/db/scripts/vitest-global-setup.mjs"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
      PNR_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    },
    fileParallelism: false, // DB tests share one database
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});

import "./env.js";
import { assertProductionConfig, createCacheFromEnv, createProviderFromEnv } from "@wl/core";
import { buildApp } from "./app.js";
import { googleConfigFromEnv, publicUrlFromEnv } from "./google.js";

assertProductionConfig();
const { provider, name } = createProviderFromEnv();
const google = googleConfigFromEnv();
const telegramBotUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "") || undefined;
const app = await buildApp({ provider, cache: createCacheFromEnv(), google, publicUrl: publicUrlFromEnv(), telegramBotUsername, trustProxy: process.env.TRUST_PROXY === "true" });
const port = Number(process.env.PORT ?? 4000);
await app.listen({ port, host: "0.0.0.0" });
app.log.info(`PNR provider: ${name}`);
app.log.info(google ? `Google login enabled (redirect URI ${google.redirectUri})` : "Google login disabled: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET");
app.log.info(telegramBotUsername ? `Telegram linking enabled for @${telegramBotUsername}` : "Telegram linking disabled: set TELEGRAM_BOT_USERNAME");

// Docker and hosting platforms send SIGTERM on deploy: stop accepting requests and let in-flight work finish.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    app.log.info({ signal }, "shutting down");
    void app.close().then(() => process.exit(0));
  });
}

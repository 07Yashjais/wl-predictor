import "./env.js";
import { createCacheFromEnv, createProviderFromEnv } from "@wl/core";
import { buildApp } from "./app.js";
import { googleConfigFromEnv, publicUrlFromEnv } from "./google.js";

const { provider, name } = createProviderFromEnv();
const google = googleConfigFromEnv();
const telegramBotUsername = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "") || undefined;
const app = await buildApp({ provider, cache: createCacheFromEnv(), google, publicUrl: publicUrlFromEnv(), telegramBotUsername });
const port = Number(process.env.PORT ?? 4000);
await app.listen({ port, host: "0.0.0.0" });
app.log.info(`PNR provider: ${name}`);
app.log.info(google ? `Google login enabled (redirect URI ${google.redirectUri})` : "Google login disabled: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET");
app.log.info(telegramBotUsername ? `Telegram linking enabled for @${telegramBotUsername}` : "Telegram linking disabled: set TELEGRAM_BOT_USERNAME");

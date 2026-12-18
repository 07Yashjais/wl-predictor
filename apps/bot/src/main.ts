import "./env.js";
import { pino } from "pino";
import { prisma } from "@wl/db";
import { assertProductionConfig, createCacheFromEnv, createProviderFromEnv, LogNotifier, PnrLookup, TrackingService } from "@wl/core";
import { BotHandlers } from "./handlers.js";
import { COMMANDS, createBot } from "./bot.js";

assertProductionConfig();
const log = pino({ name: "bot" });
const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set. Create a bot with @BotFather and add the token to .env");

const { provider, name: providerName } = createProviderFromEnv();
const lookup = new PnrLookup(provider, createCacheFromEnv());
const logError = (msg: string, err: unknown) => log.error({ err }, msg);

// The first snapshot of a new track never produces alerts, so a log notifier is enough here;
// change alerts are sent by the worker.
const tracking = new TrackingService({ prisma, lookup, notifier: new LogNotifier((m) => log.info(m)), logError });
const handlers = new BotHandlers({ prisma, lookup, tracking, logError });
const bot = createBot(token, handlers, { logError });

await bot.api.setMyCommands(COMMANDS);

async function shutdown(signal: string) {
  log.info({ signal }, "shutting down");
  await bot.stop();
  await handlers.idle(); // finish background prediction-log writes
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

// Long polling: no public URL needed. Switch to a webhook when deployed.
await bot.start({ onStart: (me) => log.info({ bot: me.username, provider: providerName }, "bot started") });

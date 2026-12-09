import { MemoryCache, RedisCache, type Cache } from "./cache.js";
import { MockPnrProvider } from "./providers/mock.js";
import { RapidApiPnrProvider } from "./providers/rapidapi.js";
import type { PnrProvider } from "./providers/types.js";
import { LogNotifier, MultiNotifier, type Notifier, type NotifyTarget } from "./tracking/notifier.js";
import { TelegramNotifier } from "./tracking/telegram.js";

type Env = Record<string, string | undefined>;

export function createProviderFromEnv(env: Env = process.env): { provider: PnrProvider; name: "mock" | "rapidapi" } {
  if (env.PNR_PROVIDER !== "rapidapi") return { provider: new MockPnrProvider(), name: "mock" };
  if (!env.RAPIDAPI_KEY) throw new Error("PNR_PROVIDER=rapidapi but RAPIDAPI_KEY is not set");
  const host = env.RAPIDAPI_HOST ?? "irctc-indian-railway-pnr-status.p.rapidapi.com";
  return { provider: new RapidApiPnrProvider(env.RAPIDAPI_KEY, host), name: "rapidapi" };
}

export function createCacheFromEnv(env: Env = process.env): Cache {
  return env.REDIS_URL ? new RedisCache(env.REDIS_URL) : new MemoryCache();
}

/** Always logs alerts; also delivers them on Telegram when TELEGRAM_BOT_TOKEN is set. */
export function createNotifierFromEnv(
  log: (msg: string) => void,
  onError: (err: unknown, target: NotifyTarget) => void,
  env: Env = process.env,
): { notifier: Notifier; channels: string[] } {
  const notifiers: Notifier[] = [new LogNotifier(log)];
  const channels = ["log"];
  if (env.TELEGRAM_BOT_TOKEN) {
    notifiers.push(new TelegramNotifier(env.TELEGRAM_BOT_TOKEN));
    channels.push("telegram");
  }
  return { notifier: new MultiNotifier(notifiers, onError), channels };
}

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

const WEAK_SALTS = new Set(["", "change-me", "dev-salt"]);

/**
 * Lists what is wrong with the environment for a production run (empty list = fine).
 * Outside production nothing is required, so local development stays easy.
 */
export function productionConfigProblems(env: Env = process.env): string[] {
  if (env.NODE_ENV !== "production") return [];
  const problems: string[] = [];

  if (!env.DATABASE_URL) problems.push("DATABASE_URL is not set");
  // Silently falling back to fake data would show users made-up tickets, so the choice must be explicit.
  if (env.PNR_PROVIDER !== "rapidapi" && env.PNR_PROVIDER !== "mock") problems.push('PNR_PROVIDER must be set to "rapidapi" (or "mock" for a demo)');
  if (WEAK_SALTS.has(env.PNR_HASH_SALT ?? "")) problems.push("PNR_HASH_SALT must be set to a long random value (not the default)");
  if (Buffer.from(env.PNR_ENCRYPTION_KEY ?? "", "base64").length !== 32) problems.push("PNR_ENCRYPTION_KEY must be 32 random bytes, base64-encoded");
  return problems;
}

/** Call first thing at startup: stops a misconfigured production service before it serves anyone. */
export function assertProductionConfig(env: Env = process.env): void {
  const problems = productionConfigProblems(env);
  if (problems.length > 0) throw new Error(`Refusing to start, fix the environment:\n- ${problems.join("\n- ")}`);
}

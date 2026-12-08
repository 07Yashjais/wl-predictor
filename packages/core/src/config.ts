import { MemoryCache, RedisCache, type Cache } from "./cache.js";
import { MockPnrProvider } from "./providers/mock.js";
import { RapidApiPnrProvider } from "./providers/rapidapi.js";
import type { PnrProvider } from "./providers/types.js";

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

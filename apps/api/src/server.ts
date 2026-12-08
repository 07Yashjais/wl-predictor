import "dotenv/config";
import { buildApp } from "./app.js";
import { RedisCache, MemoryCache } from "./lib/cache.js";
import { MockPnrProvider } from "./providers/mock.js";
import { RapidApiPnrProvider } from "./providers/rapidapi.js";

const useReal = process.env.PNR_PROVIDER === "rapidapi";
if (useReal && !process.env.RAPIDAPI_KEY) throw new Error("PNR_PROVIDER=rapidapi but RAPIDAPI_KEY is not set");

const provider = useReal
  ? new RapidApiPnrProvider(process.env.RAPIDAPI_KEY!, process.env.RAPIDAPI_HOST ?? "irctc-indian-railway-pnr-status.p.rapidapi.com")
  : new MockPnrProvider();
const cache = process.env.REDIS_URL ? new RedisCache(process.env.REDIS_URL) : new MemoryCache();

const app = await buildApp({ provider, cache });
const port = Number(process.env.PORT ?? 4000);
await app.listen({ port, host: "0.0.0.0" });
app.log.info(`PNR provider: ${useReal ? "rapidapi" : "mock"}`);

import "./env.js";
import { createCacheFromEnv, createProviderFromEnv } from "@wl/core";
import { buildApp } from "./app.js";

const { provider, name } = createProviderFromEnv();
const app = await buildApp({ provider, cache: createCacheFromEnv() });
const port = Number(process.env.PORT ?? 4000);
await app.listen({ port, host: "0.0.0.0" });
app.log.info(`PNR provider: ${name}`);

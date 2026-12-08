import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
  serializerCompiler,
  validatorCompiler,
  jsonSchemaTransform,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { z } from "zod";
import { MemoryCache, type Cache } from "./lib/cache.js";
import { MockPnrProvider } from "./providers/mock.js";
import type { PnrProvider } from "./providers/types.js";
import { pnrRoutes } from "./routes/pnr.js";
import { predictRoutes } from "./routes/predict.js";

export interface AppDeps {
  provider?: PnrProvider;
  cache?: Cache;
}

export async function buildApp(deps: AppDeps = {}) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors);
  await app.register(rateLimit, { max: 100, timeWindow: "1 minute" });
  await app.register(swagger, {
    openapi: { info: { title: "WL Predictor API", version: "0.0.1" } },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  app.get("/health", { schema: { response: { 200: z.object({ status: z.literal("ok") }) } } }, async () => ({
    status: "ok" as const,
  }));

  await app.register(predictRoutes);
  await app.register(pnrRoutes, {
    provider: deps.provider ?? new MockPnrProvider(),
    cache: deps.cache ?? new MemoryCache(),
  });

  return app;
}

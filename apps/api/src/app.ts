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
import { prisma as defaultPrisma, type PrismaClient } from "@wl/db";
import {
  LogNotifier,
  MemoryCache,
  MockPnrProvider,
  PnrLookup,
  TrackingService,
  type Cache,
  type Notifier,
  type PnrProvider,
} from "@wl/core";
import { pnrRoutes } from "./routes/pnr.js";
import { predictRoutes } from "./routes/predict.js";
import { trackRoutes } from "./routes/tracks.js";

export interface AppDeps {
  provider?: PnrProvider;
  cache?: Cache;
  notifier?: Notifier;
  prisma?: PrismaClient;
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
  const lookup = new PnrLookup(deps.provider ?? new MockPnrProvider(), deps.cache ?? new MemoryCache());
  await app.register(pnrRoutes, { lookup });

  const prisma = deps.prisma ?? defaultPrisma;
  const tracking = new TrackingService({
    prisma,
    lookup,
    notifier: deps.notifier ?? new LogNotifier((msg) => app.log.info(msg)),
    logError: (msg, err) => app.log.error({ err }, msg),
  });
  await app.register(trackRoutes, { tracking, prisma });

  return app;
}

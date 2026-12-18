import Fastify from "fastify";
import cookie from "@fastify/cookie";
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
  PredictionLogger,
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
import { authRoutes } from "./routes/auth.js";
import { trackRoutes } from "./routes/tracks.js";
import { telegramRoutes } from "./routes/telegram.js";
import { accountRoutes } from "./routes/account.js";
import type { GoogleConfig } from "./google.js";

export interface AppDeps {
  provider?: PnrProvider;
  cache?: Cache;
  notifier?: Notifier;
  prisma?: PrismaClient;
  /** Google login settings; null (the default) disables it. server.ts reads them from the environment. */
  google?: GoogleConfig | null;
  /** Where users land after login. */
  publicUrl?: string;
  /** Overrides fetch for the Google token exchange (tests). */
  fetchFn?: typeof fetch;
  cookieSecret?: string;
  /** Username of the Telegram bot (without @), used to build account-linking URLs. */
  telegramBotUsername?: string;
  /**
   * Take the client IP from X-Forwarded-For. Turn on only when every request comes through a proxy you control
   * (the website's /api proxy); otherwise a client could fake its IP and dodge rate limits.
   */
  trustProxy?: boolean;
}

export async function buildApp(deps: AppDeps = {}) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test", trustProxy: deps.trustProxy ?? false }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const cookieSecret = deps.cookieSecret ?? process.env.SESSION_SECRET ?? (process.env.NODE_ENV === "production" ? "" : "dev-only-cookie-secret");
  if (!cookieSecret) throw new Error("SESSION_SECRET must be set in production");
  await app.register(cookie, { secret: cookieSecret });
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

  const prisma = deps.prisma ?? defaultPrisma;
  const predictions = new PredictionLogger(prisma, (msg, err) => app.log.error({ err }, msg));
  app.addHook("onClose", () => predictions.idle());
  await app.register(predictRoutes, { predictions });
  const lookup = new PnrLookup(deps.provider ?? new MockPnrProvider(), deps.cache ?? new MemoryCache());
  await app.register(pnrRoutes, { lookup, predictions });

  const tracking = new TrackingService({
    prisma,
    lookup,
    notifier: deps.notifier ?? new LogNotifier((msg) => app.log.info(msg)),
    logError: (msg, err) => app.log.error({ err }, msg),
  });
  await app.register(authRoutes, {
    prisma,
    google: deps.google ?? null,
    publicUrl: deps.publicUrl ?? "http://localhost:3010",
    fetchFn: deps.fetchFn,
    telegramBotUsername: deps.telegramBotUsername,
  });
  await app.register(telegramRoutes, { prisma, botUsername: deps.telegramBotUsername });
  await app.register(accountRoutes, { prisma });
  await app.register(trackRoutes, { tracking, prisma });

  return app;
}

import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { PrismaClient } from "@wl/db";
import { createTelegramLinkToken, HttpError, LINK_PREFIX, unlinkTelegram } from "@wl/core";
import { requireUser } from "../auth.js";

/** Links a website account to the Telegram bot so alerts for web-tracked tickets reach the user's phone. */
export async function telegramRoutes(app: FastifyInstance, opts: { prisma: PrismaClient; botUsername?: string }) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const { prisma, botUsername } = opts;

  // Returns a t.me link carrying a one-time token. Pressing Start in the bot completes the link.
  r.post("/auth/telegram-link", async (req) => {
    if (!botUsername) throw new HttpError("Telegram linking isn't configured on this server", 503);
    const userId = await requireUser(req, prisma);
    const { token, expiresAt } = await createTelegramLinkToken(prisma, userId);
    return { url: `https://t.me/${botUsername}?start=${LINK_PREFIX}${token}`, expiresAt: expiresAt.toISOString() };
  });

  r.delete("/auth/telegram", async (req, reply) => {
    await unlinkTelegram(prisma, await requireUser(req, prisma));
    return reply.code(204).send();
  });
}

import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { PrismaClient } from "@wl/db";
import { deleteAccount } from "@wl/core";
import { requireUser } from "../auth.js";
import { SESSION_COOKIE } from "../session.js";

/** Lets a logged-in user erase their account and all data tied to it. */
export async function accountRoutes(app: FastifyInstance, opts: { prisma: PrismaClient }) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  r.delete("/account", async (req, reply) => {
    await deleteAccount(opts.prisma, await requireUser(req, opts.prisma));
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.code(204).send();
  });
}

import type { FastifyRequest } from "fastify";
import type { PrismaClient } from "@wl/db";
import { HttpError } from "@wl/core";

/**
 * TEMPORARY dev auth: the caller names itself with an `x-user-id` header.
 * Disabled in production. Replaced by Google/Telegram login later.
 */
export async function requireUser(req: FastifyRequest, prisma: PrismaClient): Promise<string> {
  if (process.env.NODE_ENV === "production") throw new HttpError("Authentication is not configured yet", 401);
  const id = req.headers["x-user-id"];
  if (typeof id !== "string" || !/^[\w-]{3,64}$/.test(id))
    throw new HttpError("Send an x-user-id header (temporary dev auth)", 401);
  await prisma.user.upsert({ where: { id }, update: {}, create: { id } });
  return id;
}

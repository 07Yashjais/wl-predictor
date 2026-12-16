import type { FastifyRequest } from "fastify";
import type { PrismaClient } from "@wl/db";
import { HttpError } from "@wl/core";
import { SESSION_COOKIE, userFromSession } from "./session.js";

/** The logged-in user's id, or a 401. A session cookie (Google login) is the real auth. */
export async function requireUser(req: FastifyRequest, prisma: PrismaClient): Promise<string> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    const user = await userFromSession(prisma, token);
    if (user) return user.id;
  }

  if (process.env.NODE_ENV === "production") throw new HttpError("Please log in", 401);

  // TEMPORARY dev fallback so scripts and tests can call the API without a browser: the caller names itself.
  const id = req.headers["x-user-id"];
  if (typeof id !== "string" || !/^[\w-]{3,64}$/.test(id)) throw new HttpError("Please log in", 401);
  await prisma.user.upsert({ where: { id }, update: {}, create: { id } });
  return id;
}

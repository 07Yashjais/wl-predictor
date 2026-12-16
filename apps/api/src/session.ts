import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@wl/db";

export const SESSION_COOKIE = "wl_session";
export const SESSION_DAYS = 30;

/** Only this hash is stored, so a database leak doesn't hand out working logins. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(prisma: PrismaClient, userId: string, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

export async function userFromSession(prisma: PrismaClient, token: string, now = new Date()) {
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!session || session.expiresAt <= now) return null;
  return session.user;
}

export async function destroySession(prisma: PrismaClient, token: string) {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

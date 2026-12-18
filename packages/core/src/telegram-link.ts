import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@wl/db";
import { HttpError } from "./errors.js";

export const LINK_TOKEN_MINUTES = 10;
/** Telegram deep links carry this prefix: t.me/<bot>?start=link_<token>. */
export const LINK_PREFIX = "link_";

/** Only this hash is stored, so a database leak can't be used to hijack someone's account. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Starts linking a website account to a Telegram chat. The returned token goes into a
 * t.me deep link; the user proves they own the Telegram chat by pressing Start there.
 */
export async function createTelegramLinkToken(prisma: PrismaClient, userId: string, now = new Date()) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.telegramId) throw new HttpError("Telegram is already linked to this account", 409);

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + LINK_TOKEN_MINUTES * 60_000);
  await prisma.$transaction([
    // One live token per user, and no expired leftovers.
    prisma.telegramLinkToken.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lte: now } }] } }),
    prisma.telegramLinkToken.create({ data: { tokenHash: hashToken(token), userId, expiresAt } }),
  ]);
  return { token, expiresAt };
}

export type LinkResult = { status: "linked"; movedTracks: number } | { status: "already-linked" };

/**
 * Redeems a link token for the Telegram chat that pressed Start.
 *
 * If that chat already had a bot-only account (created by messaging the bot first), its
 * tracked tickets move to the website account and the bot-only account is removed.
 * A chat that belongs to a different website account is never taken over.
 */
export async function redeemTelegramLinkToken(
  prisma: PrismaClient,
  token: string,
  telegramId: string,
  now = new Date(),
): Promise<LinkResult> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.telegramLinkToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.expiresAt <= now) throw new HttpError("This link has expired. Open the website and press “Connect Telegram” again.", 400);
    // Single use: whoever deletes the row first wins.
    if ((await tx.telegramLinkToken.deleteMany({ where: { id: row.id } })).count === 0) {
      throw new HttpError("This link has already been used.", 400);
    }

    const web = await tx.user.findUniqueOrThrow({ where: { id: row.userId } });
    if (web.telegramId === telegramId) return { status: "already-linked" as const };
    if (web.telegramId) throw new HttpError("That website account is already linked to a different Telegram account.", 409);

    let movedTracks = 0;
    const botUser = await tx.user.findUnique({ where: { telegramId }, include: { tracks: { select: { id: true, pnrHash: true } } } });
    if (botUser) {
      if (botUser.googleSub || botUser.email) {
        throw new HttpError("This Telegram account is already linked to another website account.", 409);
      }
      const owned = new Set((await tx.trackedPnr.findMany({ where: { userId: web.id }, select: { pnrHash: true } })).map((t) => t.pnrHash));
      for (const t of botUser.tracks) {
        if (owned.has(t.pnrHash)) {
          await tx.trackedPnr.delete({ where: { id: t.id } }); // the website account already tracks it
        } else {
          await tx.trackedPnr.update({ where: { id: t.id }, data: { userId: web.id } });
          movedTracks++;
        }
      }
      await tx.alert.updateMany({ where: { userId: botUser.id }, data: { userId: web.id } });
      await tx.user.delete({ where: { id: botUser.id } }); // frees the unique telegramId
    }

    // notifyTelegram is switched back on: linking is an explicit request for alerts there.
    await tx.user.update({ where: { id: web.id }, data: { telegramId, notifyTelegram: true } });
    return { status: "linked" as const, movedTracks };
  });
}

/** Detaches Telegram from a website account. Tracked tickets stay; alerts just stop going to that chat. */
export async function unlinkTelegram(prisma: PrismaClient, userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { telegramId: null } });
}

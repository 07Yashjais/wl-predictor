import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { createTelegramLinkToken, redeemTelegramLinkToken, unlinkTelegram } from "./telegram-link.js";

const NOW = new Date("2026-12-18T10:00:00Z");
const TG = "555000111";
const track = (userId: string, pnrHash: string) =>
  prisma.trackedPnr.create({ data: { userId, pnrHash, trainNumber: "12301", travelDate: new Date("2027-01-10"), travelClass: "3A" } });

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, tracked_pnrs, alerts, telegram_link_tokens CASCADE");
  await prisma.user.create({ data: { id: "web", email: "asha@example.com", googleSub: "g1" } });
});
afterAll(() => prisma.$disconnect());

describe("createTelegramLinkToken", () => {
  it("stores only a hash, expires in 10 minutes and replaces the user's older token", async () => {
    const first = await createTelegramLinkToken(prisma, "web", NOW);
    const second = await createTelegramLinkToken(prisma, "web", NOW);
    expect(second.expiresAt.toISOString()).toBe("2026-12-18T10:10:00.000Z");
    const rows = await prisma.telegramLinkToken.findMany();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(second.token);
    await expect(redeemTelegramLinkToken(prisma, first.token, TG, NOW)).rejects.toThrow(/expired/);
  });

  it("refuses when Telegram is already linked", async () => {
    await prisma.user.update({ where: { id: "web" }, data: { telegramId: "999" } });
    await expect(createTelegramLinkToken(prisma, "web", NOW)).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("redeemTelegramLinkToken", () => {
  it("links the Telegram chat to the website account", async () => {
    await prisma.user.update({ where: { id: "web" }, data: { notifyTelegram: false } });
    const { token } = await createTelegramLinkToken(prisma, "web", NOW);
    expect(await redeemTelegramLinkToken(prisma, token, TG, NOW)).toEqual({ status: "linked", movedTracks: 0 });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: "web" } })).toMatchObject({ telegramId: TG, notifyTelegram: true });
  });

  it("is single use and rejects unknown or expired tokens", async () => {
    const { token } = await createTelegramLinkToken(prisma, "web", NOW);
    await redeemTelegramLinkToken(prisma, token, TG, NOW);
    await expect(redeemTelegramLinkToken(prisma, token, TG, NOW)).rejects.toThrow(/expired/); // already deleted
    await expect(redeemTelegramLinkToken(prisma, "nope", TG, NOW)).rejects.toMatchObject({ statusCode: 400 });

    await prisma.user.update({ where: { id: "web" }, data: { telegramId: null } });
    const late = await createTelegramLinkToken(prisma, "web", NOW);
    const later = new Date(NOW.getTime() + 11 * 60_000);
    await expect(redeemTelegramLinkToken(prisma, late.token, TG, later)).rejects.toThrow(/expired/);
  });

  it("moves a bot-only account's tickets over and drops its duplicates", async () => {
    await prisma.user.create({ data: { id: "bot", telegramId: TG } });
    await track("bot", "hash-a");
    await track("bot", "hash-dup");
    await track("web", "hash-dup");
    const mine = await track("web", "hash-w");
    await prisma.alert.create({ data: { userId: "bot", trackedPnrId: (await prisma.trackedPnr.findFirstOrThrow({ where: { userId: "bot", pnrHash: "hash-a" } })).id, type: "ODDS_CHANGED", channel: "TELEGRAM", message: "m" } });

    const { token } = await createTelegramLinkToken(prisma, "web", NOW);
    expect(await redeemTelegramLinkToken(prisma, token, TG, NOW)).toEqual({ status: "linked", movedTracks: 1 });

    expect(await prisma.user.findUnique({ where: { id: "bot" } })).toBeNull();
    const hashes = (await prisma.trackedPnr.findMany({ where: { userId: "web" } })).map((t) => t.pnrHash).sort();
    expect(hashes).toEqual(["hash-a", "hash-dup", "hash-w"]);
    expect(mine.id).toBeTruthy();
    expect(await prisma.alert.count({ where: { userId: "web" } })).toBe(1);
  });

  it("never takes over a Telegram chat that belongs to another website account", async () => {
    await prisma.user.create({ data: { id: "other", email: "ravi@example.com", googleSub: "g2", telegramId: TG } });
    const { token } = await createTelegramLinkToken(prisma, "web", NOW);
    await expect(redeemTelegramLinkToken(prisma, token, TG, NOW)).rejects.toMatchObject({ statusCode: 409 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: "other" } })).telegramId).toBe(TG);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: "web" } })).telegramId).toBeNull();
  });

  it("refuses a website account that is linked to a different chat", async () => {
    const { token } = await createTelegramLinkToken(prisma, "web", NOW);
    await prisma.user.update({ where: { id: "web" }, data: { telegramId: "999" } });
    await expect(redeemTelegramLinkToken(prisma, token, TG, NOW)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("says so when the same chat is already linked", async () => {
    const { token } = await createTelegramLinkToken(prisma, "web", NOW);
    await prisma.user.update({ where: { id: "web" }, data: { telegramId: TG } });
    expect(await redeemTelegramLinkToken(prisma, token, TG, NOW)).toEqual({ status: "already-linked" });
  });
});

describe("unlinkTelegram", () => {
  it("detaches the chat but keeps the tickets", async () => {
    await prisma.user.update({ where: { id: "web" }, data: { telegramId: TG } });
    await track("web", "hash-a");
    await unlinkTelegram(prisma, "web");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: "web" } })).telegramId).toBeNull();
    expect(await prisma.trackedPnr.count({ where: { userId: "web" } })).toBe(1);
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { deleteAccount } from "./account.js";

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, tracked_pnrs, alerts, telegram_link_tokens, predictions_log CASCADE");
});
afterAll(() => prisma.$disconnect());

async function seed(id: string) {
  await prisma.user.create({ data: { id, email: `${id}@example.com`, telegramId: `tg-${id}` } });
  const track = await prisma.trackedPnr.create({
    data: { userId: id, pnrHash: `hash-${id}`, pnrEncrypted: "secret-blob", trainNumber: "12301", travelDate: new Date("2027-01-10"), travelClass: "3A" },
  });
  await prisma.pnrSnapshot.create({ data: { trackedPnrId: track.id, rawStatus: "GNWL/9", statusKind: "WL", daysToTravel: 5, chartPrepared: false } });
  await prisma.outcome.create({ data: { trackedPnrId: track.id, result: "CONFIRMED", source: "API" } });
  await prisma.alert.create({ data: { userId: id, trackedPnrId: track.id, type: "ODDS_CHANGED", channel: "TELEGRAM", message: "m" } });
  await prisma.session.create({ data: { tokenHash: `s-${id}`, userId: id, expiresAt: new Date(Date.now() + 1e6) } });
  await prisma.predictionLog.create({
    data: { source: "TRACK", trackedPnrId: track.id, inputs: { wlPosition: 9 }, probability: 0.5, rangeLow: 0.4, rangeHigh: 0.6, modelVersion: "rules-v1" },
  });
  return track.id;
}

describe("deleteAccount", () => {
  it("removes the user and everything tied to them, but keeps anonymous prediction rows", async () => {
    await seed("a");
    await prisma.telegramLinkToken.create({ data: { tokenHash: "t-a", userId: "a", expiresAt: new Date(Date.now() + 1e6) } });
    await deleteAccount(prisma, "a");

    expect(await prisma.user.count()).toBe(0);
    for (const table of ["trackedPnr", "pnrSnapshot", "outcome", "alert", "session", "telegramLinkToken"] as const) {
      expect(await (prisma[table] as { count(): Promise<number> }).count(), table).toBe(0);
    }
    const [log] = await prisma.predictionLog.findMany();
    expect(log).toMatchObject({ trackedPnrId: null, probability: 0.5 });
  });

  it("leaves other users alone and is safe to repeat", async () => {
    await seed("a");
    await seed("b");
    await deleteAccount(prisma, "a");
    await deleteAccount(prisma, "a");
    expect((await prisma.user.findMany()).map((u) => u.id)).toEqual(["b"]);
    expect(await prisma.trackedPnr.count()).toBe(1);
    expect(await prisma.alert.count()).toBe(1);
  });
});

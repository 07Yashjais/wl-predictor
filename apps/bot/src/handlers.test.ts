import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import {
  createTelegramLinkToken, LogNotifier, NullCache, PnrLookup, PnrNotFoundError, ProviderError, TrackingService,
  type PnrProvider, type PnrStatus,
} from "@wl/core";
import { BotHandlers } from "./handlers.js";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const PNR = "4409876543";
const TG = "777000111";

class FakeProvider implements PnrProvider {
  fail: Error | null = null;
  status: PnrStatus = {
    trainNumber: "12301", trainName: "HOWRAH RAJDHANI", travelDate: inDays(20),
    from: "NDLS", to: "HWH", boardingPoint: "NDLS", travelClass: "3A", quota: "GN", chartPrepared: false,
    fetchedAt: "",
    passengers: [
      { serial: 1, rawCurrentStatus: "GNWL/25", status: { kind: "WL", wlType: "GNWL", position: 25 } },
      { serial: 2, rawCurrentStatus: "CNF/B1/12", status: { kind: "CNF" } },
    ],
  };
  async getStatus() {
    if (this.fail) throw this.fail;
    return structuredClone(this.status);
  }
}

let provider: FakeProvider;
let h: BotHandlers;

beforeEach(async () => {
  await h?.idle(); // let the previous test's background log writes land before truncating
  await prisma.$executeRawUnsafe("TRUNCATE users, tracked_pnrs, pnr_snapshots, outcomes, alerts, predictions_log CASCADE");
  provider = new FakeProvider();
  const lookup = new PnrLookup(provider, new NullCache());
  const tracking = new TrackingService({ prisma, lookup, notifier: new LogNotifier(() => {}) });
  h = new BotHandlers({ prisma, lookup, tracking, logError: () => {} });
});
afterAll(() => prisma.$disconnect());

describe("BotHandlers", () => {
  it("/start creates a user keyed only by Telegram id", async () => {
    await h.start(TG);
    await h.start(TG);
    const users = await prisma.user.findMany();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ telegramId: TG, email: null, name: null });
  });

  it("checking a PNR shows odds per passenger and offers tracking", async () => {
    const reply = await h.checkPnr(PNR);
    expect(reply.text).toContain("12301 HOWRAH RAJDHANI");
    expect(reply.text).toMatch(/Passenger 1: GNWL\/25 → \d+% chance/);
    expect(reply.text).toContain("Passenger 2: CNF/B1/12 ✅");
    expect(reply.text).toContain("Why:");
    expect(reply.trackPnr).toBe(PNR);
  });

  it("logs one PNR_CHECK prediction per waitlisted passenger, without the PNR", async () => {
    await h.checkPnr(PNR);
    await h.idle();
    const rows = await prisma.predictionLog.findMany();
    expect(rows).toHaveLength(1); // passenger 2 is confirmed, so there is nothing to predict
    expect(rows[0]).toMatchObject({ source: "PNR_CHECK", modelVersion: "rules-v1" });
    expect(JSON.stringify(rows[0])).not.toContain(PNR);
  });

  it("doesn't offer tracking for a fully confirmed or charted ticket", async () => {
    provider.status.chartPrepared = true;
    expect((await h.checkPnr(PNR)).trackPnr).toBeUndefined();
  });

  it("turns provider errors into friendly messages", async () => {
    provider.fail = new PnrNotFoundError("flushed");
    expect((await h.checkPnr(PNR)).text).toContain("couldn't find that PNR");
    provider.fail = new ProviderError("down");
    expect((await h.checkPnr(PNR)).text).toContain("isn't responding");
  });

  it("tracks, lists and stops a ticket by its list number", async () => {
    expect((await h.track(TG, PNR)).text).toContain("Tracking started");
    expect((await h.track(TG, PNR)).text).toContain("already tracking");

    const list = await h.myTracks(TG);
    expect(list.text).toContain("1. 12301 HOWRAH RAJDHANI");
    expect(list.text).not.toContain(PNR);

    expect((await h.stop(TG, "2")).text).toContain("from 1 to 1");
    expect((await h.stop(TG, "1")).text).toContain("Stopped tracking");
    expect((await h.myTracks(TG)).text).toContain("aren't tracking");

    const row = await prisma.trackedPnr.findFirstOrThrow();
    expect(row.pnrEncrypted).toBeNull();
  });

  it("shows the tracking service's reason when a ticket can't be tracked", async () => {
    provider.status.passengers = [{ serial: 1, rawCurrentStatus: "CNF/B1/12", status: { kind: "CNF" } }];
    expect((await h.track(TG, PNR)).text).toContain("already confirmed");
  });

  it("/start link_<token> links the chat to a website account and keeps tickets tracked from the bot", async () => {
    await h.track(TG, PNR); // tracked from the bot first, under a bot-only account
    await prisma.user.create({ data: { id: "web", email: "asha@example.com", googleSub: "g1" } });
    const { token } = await createTelegramLinkToken(prisma, "web");

    const reply = await h.link(TG, token);
    expect(reply.text).toContain("Telegram is now linked");
    expect(reply.text).toContain("1 ticket(s)");
    expect(await prisma.user.findUnique({ where: { telegramId: TG } })).toMatchObject({ id: "web" });
    expect(await prisma.user.count()).toBe(1);
    expect((await h.myTracks(TG)).text).toContain("12301 HOWRAH RAJDHANI");

    expect((await h.link(TG, token)).text).toContain("expired"); // single use
    expect((await h.link(TG, "garbage")).text).toContain("expired");
  });

  it("/deletedata asks first, then erases the chat's account and tickets", async () => {
    expect((await h.deleteData(TG, "")).text).toContain("don't have any data");
    await h.track(TG, PNR);
    const ask = await h.deleteData(TG, "");
    expect(ask.text).toContain("/deletedata confirm");
    expect(ask.text).not.toContain("website account");
    expect(await prisma.user.count()).toBe(1); // asking changes nothing

    expect((await h.deleteData(TG, "CONFIRM")).text).toContain("deleted");
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.trackedPnr.count()).toBe(0);
  });

  it("/deletedata warns when the chat is linked to a website account", async () => {
    await prisma.user.create({ data: { id: "web", email: "asha@example.com", googleSub: "g1", telegramId: TG } });
    expect((await h.deleteData(TG, "")).text).toContain("website account");
  });

  it("a tapped feedback answer is saved for the chat's own past tickets only", async () => {
    await prisma.user.create({ data: { id: "u1", telegramId: TG } });
    await prisma.user.create({ data: { id: "u2", telegramId: "888" } });
    const t = await prisma.trackedPnr.create({
      data: { userId: "u1", pnrHash: "h1", trainNumber: "12301", travelDate: new Date(inDays(-3)), travelClass: "3A" },
    });

    expect((await h.feedback(TG, t.id, "CONFIRMED")).text).toContain("✅ Confirmed");
    expect(await prisma.outcome.findUniqueOrThrow({ where: { trackedPnrId: t.id } })).toMatchObject({ result: "CONFIRMED", source: "USER" });

    expect((await h.feedback("888", t.id, "RAC")).text).toContain("Track not found"); // someone else's ticket
    expect((await h.feedback("000", t.id, "RAC")).text).toContain("/start");
    expect((await prisma.outcome.findUniqueOrThrow({ where: { trackedPnrId: t.id } })).result).toBe("CONFIRMED");
  });

  it("/alerts toggles Telegram delivery, and blocking the bot turns it off", async () => {
    await h.start(TG);
    expect((await h.setAlerts(TG, "maybe")).text).toContain("/alerts on");
    await h.setAlerts(TG, "off");
    expect((await prisma.user.findUniqueOrThrow({ where: { telegramId: TG } })).notifyTelegram).toBe(false);
    await h.setAlerts(TG, "ON");
    expect((await prisma.user.findUniqueOrThrow({ where: { telegramId: TG } })).notifyTelegram).toBe(true);
    await h.blocked(TG);
    expect((await prisma.user.findUniqueOrThrow({ where: { telegramId: TG } })).notifyTelegram).toBe(false);
  });
});

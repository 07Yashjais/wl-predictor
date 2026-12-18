import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { NullCache } from "../cache.js";
import { PnrLookup } from "../pnr-lookup.js";
import type { Notifier, NotifyTarget, SendExtra } from "./notifier.js";
import { feedbackCallback, parseFeedbackCallback } from "./feedback.js";
import { TrackingService } from "./service.js";

class FakeNotifier implements Notifier {
  sent: { target: NotifyTarget; message: string; extra?: SendExtra }[] = [];
  fail = false;
  async send(target: NotifyTarget, message: string, extra?: SendExtra) {
    if (this.fail) throw new Error("telegram down");
    this.sent.push({ target, message, extra });
    return ["TELEGRAM" as const];
  }
}

let notifier: FakeNotifier;
let service: TrackingService;
let clock: Date;
const errors: string[] = [];

const track = (id: string, userId: string, travelDate: string, extra: Record<string, unknown> = {}) =>
  prisma.trackedPnr.create({
    data: { id, userId, pnrHash: `h-${id}`, trainNumber: "12301", trainName: "HOWRAH RAJDHANI", fromStation: "NDLS", toStation: "HWH", travelDate: new Date(travelDate), travelClass: "3A", ...extra },
  });

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE users, tracked_pnrs, outcomes, alerts CASCADE");
  await prisma.user.create({ data: { id: "tg-user", telegramId: "111" } });
  await prisma.user.create({ data: { id: "web-only" } });
  clock = new Date("2026-12-20T10:00:00Z");
  notifier = new FakeNotifier();
  errors.length = 0;
  service = new TrackingService({
    prisma, notifier, lookup: new PnrLookup({ getStatus: async () => { throw new Error("unused"); } }, new NullCache()),
    now: () => clock, logError: (m) => errors.push(m),
  });
});
afterAll(() => prisma.$disconnect());

describe("feedback callbacks", () => {
  it("round-trips and fits Telegram's 64-byte limit", () => {
    const data = feedbackCallback("cmxt0gy3d0001l0mkzavt01v0", "WAITLISTED");
    expect(Buffer.byteLength(data)).toBeLessThanOrEqual(64);
    expect(parseFeedbackCallback(data)).toEqual({ trackId: "cmxt0gy3d0001l0mkzavt01v0", result: "WAITLISTED" });
  });
  it("rejects anything else", () => {
    for (const bad of ["fb:abc:Z", "fb::C", "track:1234567890", "fb:a b:C", ""]) expect(parseFeedbackCallback(bad), bad).toBeNull();
  });
});

describe("recordFeedback", () => {
  it("saves the user's answer after the travel date and replaces an automatic result", async () => {
    await track("t1", "tg-user", "2026-12-18");
    await prisma.outcome.create({ data: { trackedPnrId: "t1", result: "WAITLISTED", source: "API", finalStatus: "GNWL/3" } });

    expect(await service.recordFeedback("tg-user", "t1", "CONFIRMED")).toEqual({ result: "CONFIRMED", source: "USER" });
    expect(await prisma.outcome.findUniqueOrThrow({ where: { trackedPnrId: "t1" } })).toMatchObject({ result: "CONFIRMED", source: "USER", finalStatus: "GNWL/3" });
    // changing their mind is allowed
    expect((await service.recordFeedback("tg-user", "t1", "RAC")).result).toBe("RAC");
    expect(await prisma.outcome.count()).toBe(1);
  });

  it("creates the outcome when there was none (for example the PNR was flushed)", async () => {
    await track("t1", "tg-user", "2026-12-18", { currentStatus: "GNWL/9" });
    await service.recordFeedback("tg-user", "t1", "CANCELLED");
    expect(await prisma.outcome.findUniqueOrThrow({ where: { trackedPnrId: "t1" } })).toMatchObject({ result: "CANCELLED", source: "USER", finalStatus: "GNWL/9" });
  });

  it("refuses before or on the travel date, and for someone else's ticket", async () => {
    await track("future", "tg-user", "2026-12-25");
    await track("today", "tg-user", "2026-12-20");
    await track("t1", "tg-user", "2026-12-18");
    await expect(service.recordFeedback("tg-user", "future", "CONFIRMED")).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.recordFeedback("tg-user", "today", "CONFIRMED")).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.recordFeedback("web-only", "t1", "CONFIRMED")).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.recordFeedback("tg-user", "nope", "CONFIRMED")).rejects.toMatchObject({ statusCode: 404 });
    expect(await prisma.outcome.count()).toBe(0);
  });

  it("is included, without private fields, in the track list", async () => {
    await track("t1", "tg-user", "2026-12-18");
    await service.recordFeedback("tg-user", "t1", "CONFIRMED");
    const [row] = await service.listTracks("tg-user");
    expect(row.outcome).toEqual({ result: "CONFIRMED", source: "USER" });
    expect(JSON.stringify(row)).not.toMatch(/pnrHash|pnrEncrypted|feedbackAskedAt/);
  });
});

describe("sendFeedbackPrompts", () => {
  it("asks once, with four answer buttons, and never again", async () => {
    await track("t1", "tg-user", "2026-12-18");
    expect(await service.sendFeedbackPrompts()).toBe(1);

    const [{ target, message, extra }] = notifier.sent;
    expect(target.telegramId).toBe("111");
    expect(message).toContain("12301 HOWRAH RAJDHANI on 2026-12-18 (NDLS → HWH)");
    expect(extra?.buttons?.map((b) => parseFeedbackCallback(b.data)?.result)).toEqual(["CONFIRMED", "RAC", "WAITLISTED", "CANCELLED"]);
    expect(message).not.toMatch(/\d{10}/); // never a PNR

    expect(await service.sendFeedbackPrompts()).toBe(0);
    expect(notifier.sent).toHaveLength(1);
  });

  it("skips: not yet past, already answered, too old, no Telegram, alerts off", async () => {
    await track("today", "tg-user", "2026-12-20");
    await track("answered", "tg-user", "2026-12-18");
    await prisma.outcome.create({ data: { trackedPnrId: "answered", result: "CONFIRMED", source: "USER" } });
    await track("old", "tg-user", "2026-10-01");
    await track("web", "web-only", "2026-12-18");
    await prisma.user.create({ data: { id: "muted", telegramId: "222", notifyTelegram: false } });
    await track("muted", "muted", "2026-12-18");
    expect(await service.sendFeedbackPrompts()).toBe(0);
    expect(notifier.sent).toHaveLength(0);
  });

  it("still asks when only an automatic result exists", async () => {
    await track("t1", "tg-user", "2026-12-18");
    await prisma.outcome.create({ data: { trackedPnrId: "t1", result: "WAITLISTED", source: "API" } });
    expect(await service.sendFeedbackPrompts()).toBe(1);
  });

  it("doesn't let a delivery failure stop the others, and doesn't retry forever", async () => {
    await track("t1", "tg-user", "2026-12-18");
    notifier.fail = true;
    expect(await service.sendFeedbackPrompts()).toBe(0);
    expect(errors).toHaveLength(1);
    notifier.fail = false;
    expect(await service.sendFeedbackPrompts()).toBe(0); // marked as asked, not retried
  });
});

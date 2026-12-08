import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@wl/db";
import { NullCache } from "../cache.js";
import { PnrNotFoundError, ProviderError } from "../errors.js";
import { PnrLookup } from "../pnr-lookup.js";
import type { ParsedStatus, PnrProvider, PnrStatus } from "../providers/types.js";
import type { Channel, Notifier, NotifyTarget } from "./notifier.js";
import { TrackingService } from "./service.js";

const PNR = "4401234567";

class FakeProvider implements PnrProvider {
  fail: Error | null = null;
  constructor(public status: PnrStatus) {}
  async getStatus() {
    if (this.fail) throw this.fail;
    return structuredClone(this.status);
  }
}

class FakeNotifier implements Notifier {
  sent: { to: string; message: string }[] = [];
  async send(target: NotifyTarget, message: string): Promise<Channel[]> {
    this.sent.push({ to: target.id, message });
    return ["TELEGRAM"];
  }
}

const ticket = (s: ParsedStatus, raw: string, chartPrepared = false): PnrStatus => ({
  trainNumber: "12301", trainName: "HOWRAH RAJDHANI", travelDate: "2026-12-27",
  from: "NDLS", to: "HWH", boardingPoint: "NDLS", travelClass: "3A", quota: "GN",
  chartPrepared, fetchedAt: "", passengers: [{ serial: 1, rawCurrentStatus: raw, status: s }],
});
const wl = (n: number) => ticket({ kind: "WL", wlType: "GNWL", position: n }, `GNWL/${n}`);

let clock: Date;
let provider: FakeProvider;
let notifier: FakeNotifier;
let service: TrackingService;

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    "TRUNCATE users, tracked_pnrs, pnr_snapshots, outcomes, alerts, predictions_log CASCADE",
  );
  await prisma.user.create({ data: { id: "u1", telegramId: "111" } });
  await prisma.user.create({ data: { id: "u2" } });
  clock = new Date("2026-12-09T10:00:00Z");
  provider = new FakeProvider(wl(30));
  notifier = new FakeNotifier();
  service = new TrackingService({
    prisma, notifier, lookup: new PnrLookup(provider, new NullCache()),
    now: () => clock, logError: () => {},
  });
});
afterAll(() => prisma.$disconnect());

describe("createTrack", () => {
  it("stores only the hash and an encrypted PNR, plus a first snapshot and prediction log", async () => {
    const { track, created } = await service.createTrack("u1", PNR);
    expect(created).toBe(true);
    expect(JSON.stringify(track)).not.toContain(PNR);

    const row = await prisma.trackedPnr.findUniqueOrThrow({ where: { id: track.id } });
    expect(row.pnrEncrypted).toBeTruthy();
    expect(row.pnrEncrypted).not.toContain(PNR);
    expect(row.pnrHash).not.toContain(PNR);
    expect(row).toMatchObject({ wlType: "GNWL", originalWlPosition: 30, active: true });
    // 18 days to travel -> poll again in 24h
    expect(row.nextPollAt?.toISOString()).toBe("2026-12-10T10:00:00.000Z");

    expect(await prisma.pnrSnapshot.count()).toBe(1);
    expect(await prisma.predictionLog.count({ where: { source: "TRACK" } })).toBe(1);
    expect(notifier.sent).toHaveLength(0);
  });

  it("is idempotent while active", async () => {
    const a = await service.createTrack("u1", PNR);
    const b = await service.createTrack("u1", PNR);
    expect(b.created).toBe(false);
    expect(b.track.id).toBe(a.track.id);
    expect(await prisma.pnrSnapshot.count()).toBe(1);
  });

  it("refuses confirmed tickets and prepared charts", async () => {
    provider.status = ticket({ kind: "CNF" }, "CNF/B1/4/LB");
    await expect(service.createTrack("u1", PNR)).rejects.toMatchObject({ statusCode: 422 });
    provider.status = { ...wl(5), chartPrepared: true };
    await expect(service.createTrack("u1", PNR)).rejects.toMatchObject({ statusCode: 422 });
  });
});

describe("pollTrack", () => {
  it("records a snapshot and alerts when the waitlist moves", async () => {
    const { track } = await service.createTrack("u1", PNR);
    clock = new Date("2026-12-10T10:00:00Z");
    provider.status = wl(6);

    expect(await service.pollTrack(track.id)).toBe("polled");
    expect(await prisma.pnrSnapshot.count({ where: { trackedPnrId: track.id } })).toBe(2);
    const types = (await prisma.alert.findMany()).map((a) => a.type);
    expect(types).toContain("WL_MOVED");
    expect(notifier.sent[0]!.message).toContain("12301 HOWRAH RAJDHANI");
    expect(notifier.sent[0]!.message).toContain("WL 30 to WL 6");
  });

  it("does not alert when nothing changed", async () => {
    const { track } = await service.createTrack("u1", PNR);
    clock = new Date("2026-12-09T16:00:00Z");
    await service.pollTrack(track.id);
    expect(notifier.sent).toHaveLength(0);
  });

  it("confirmation ends tracking, wipes the PNR and records the outcome", async () => {
    const { track } = await service.createTrack("u1", PNR);
    provider.status = ticket({ kind: "CNF" }, "CNF/B2/12/LB");

    expect(await service.pollTrack(track.id)).toBe("ended");
    const row = await prisma.trackedPnr.findUniqueOrThrow({ where: { id: track.id }, include: { outcome: true } });
    expect(row).toMatchObject({ active: false, pnrEncrypted: null, nextPollAt: null });
    expect(row.outcome).toMatchObject({ result: "CONFIRMED", source: "API" });
    expect((await prisma.alert.findMany()).map((a) => a.type)).toEqual(["CONFIRMED"]);
  });

  it("chart prepared while still waitlisted records WAITLISTED", async () => {
    const { track } = await service.createTrack("u1", PNR);
    provider.status = { ...wl(4), chartPrepared: true };
    expect(await service.pollTrack(track.id)).toBe("ended");
    expect(await prisma.outcome.findUnique({ where: { trackedPnrId: track.id } })).toMatchObject({ result: "WAITLISTED" });
  });

  it("a flushed PNR ends tracking without an outcome", async () => {
    const { track } = await service.createTrack("u1", PNR);
    provider.fail = new PnrNotFoundError("FLUSHED PNR");
    expect(await service.pollTrack(track.id)).toBe("ended");
    expect(await prisma.outcome.count()).toBe(0);
  });

  it("provider outages are rethrown for retry and leave the track active", async () => {
    const { track } = await service.createTrack("u1", PNR);
    provider.fail = new ProviderError("HTTP 503");
    await expect(service.pollTrack(track.id)).rejects.toBeInstanceOf(ProviderError);
    expect((await prisma.trackedPnr.findUniqueOrThrow({ where: { id: track.id } })).active).toBe(true);
  });

  it("a notifier failure does not lose the snapshot", async () => {
    const { track } = await service.createTrack("u1", PNR);
    notifier.send = async () => {
      throw new Error("telegram down");
    };
    provider.status = wl(2);
    expect(await service.pollTrack(track.id)).toBe("polled");
    expect(await prisma.pnrSnapshot.count()).toBe(2);
  });
});

describe("queries", () => {
  it("claimDueTracks claims each due track once, with a lease", async () => {
    const { track } = await service.createTrack("u1", PNR);
    expect(await service.claimDueTracks()).toHaveLength(0);

    clock = new Date("2026-12-10T10:00:01Z");
    const claimed = await service.claimDueTracks();
    expect(claimed.map((t) => t.id)).toEqual([track.id]);
    expect(claimed[0]!.leaseUntil.toISOString()).toBe("2026-12-10T10:30:01.000Z");
    // a second scan right after does not claim it again
    expect(await service.claimDueTracks()).toHaveLength(0);

    // if the poll never completes, it becomes due again after the lease
    clock = new Date("2026-12-10T10:31:00Z");
    expect(await service.claimDueTracks()).toHaveLength(1);
  });

  it("a successful poll replaces the lease with the real schedule", async () => {
    const { track } = await service.createTrack("u1", PNR);
    clock = new Date("2026-12-10T10:00:01Z");
    await service.claimDueTracks();
    await service.pollTrack(track.id);
    const row = await prisma.trackedPnr.findUniqueOrThrow({ where: { id: track.id } });
    expect(row.nextPollAt?.toISOString()).toBe("2026-12-11T10:00:01.000Z");
  });

  it("stopped tracks are never claimed", async () => {
    const { track } = await service.createTrack("u1", PNR);
    await service.stopTrack("u1", track.id);
    clock = new Date("2026-12-20T00:00:00Z");
    expect(await service.claimDueTracks()).toHaveLength(0);
  });

  it("users only see and stop their own tracks", async () => {
    const { track } = await service.createTrack("u1", PNR);
    expect(await service.listTracks("u2")).toHaveLength(0);
    await expect(service.history("u2", track.id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.stopTrack("u2", track.id)).rejects.toMatchObject({ statusCode: 404 });

    const { snapshots } = await service.history("u1", track.id);
    expect(snapshots[0]).toMatchObject({ statusKind: "WL", wlPosition: 30 });

    await service.stopTrack("u1", track.id);
    const row = await prisma.trackedPnr.findUniqueOrThrow({ where: { id: track.id } });
    expect(row).toMatchObject({ active: false, pnrEncrypted: null });
  });
});

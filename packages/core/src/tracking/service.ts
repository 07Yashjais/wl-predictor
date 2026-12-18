import type { AlertType, OutcomeResult, Prisma, PrismaClient, TrackedPnr, User } from "@wl/db";
import { daysBetween, predict } from "@wl/predictor";
import { decryptPnr, encryptPnr } from "../crypto.js";
import { HttpError, PnrNotFoundError } from "../errors.js";
import type { PnrLookup } from "../pnr-lookup.js";
import type { ParsedStatus, PnrStatus } from "../providers/types.js";
import { pickTicketPassenger, predictionInput } from "../ticket.js";
import { feedbackCallback, FEEDBACK_LABELS } from "./feedback.js";
import { detectChanges, type DetectedChange, type TicketState } from "./changes.js";
import type { Notifier } from "./notifier.js";
import { computeNextPoll, isPastTravel } from "./schedule.js";

/** Fields that are safe to return to clients (never pnrHash or pnrEncrypted). */
export const TRACK_PUBLIC_SELECT = {
  id: true,
  trainNumber: true,
  trainName: true,
  fromStation: true,
  toStation: true,
  travelDate: true,
  travelClass: true,
  quota: true,
  wlType: true,
  originalWlPosition: true,
  currentStatus: true,
  lastProbability: true,
  chartPrepared: true,
  active: true,
  nextPollAt: true,
  lastPolledAt: true,
  createdAt: true,
  /** How the ticket turned out, and whether the railway data (API) or the user said so. */
  outcome: { select: { result: true, source: true } },
} satisfies Prisma.TrackedPnrSelect;

export type PollResult = "polled" | "ended" | "skipped";

export interface TrackingDeps {
  prisma: PrismaClient;
  lookup: PnrLookup;
  notifier: Notifier;
  now?: () => Date;
  logError?: (msg: string, err: unknown) => void;
}

type TrackWithUser = TrackedPnr & { user: User };

const toDbDate = (d: string) => new Date(`${d}T00:00:00.000Z`);
const positionOf = (s: ParsedStatus) => (s.kind === "WL" || s.kind === "RAC" ? s.position : null);
const wlTypeOf = (s: ParsedStatus) => (s.kind === "WL" ? s.wlType : s.kind === "RAC" ? ("RAC" as const) : null);
const OUTCOME: Partial<Record<ParsedStatus["kind"], OutcomeResult>> = { CNF: "CONFIRMED", RAC: "RAC", WL: "WAITLISTED" };

export class TrackingService {
  private now: () => Date;
  private logError: (msg: string, err: unknown) => void;

  constructor(private deps: TrackingDeps) {
    this.now = deps.now ?? (() => new Date());
    this.logError = deps.logError ?? ((msg, err) => console.error(msg, err));
  }

  /** Starts tracking a PNR for a user. Idempotent while the track is active. */
  async createTrack(userId: string, pnr: string) {
    const { prisma, lookup } = this.deps;
    const { pnrHash, status } = await lookup.lookup(pnr);

    const passenger = pickTicketPassenger(status);
    if (!passenger) throw new HttpError("This PNR has no passengers", 422);
    if (status.passengers.every((p) => p.status.kind === "CNF"))
      throw new HttpError("This ticket is already confirmed, so there is nothing to track", 422);
    if (status.chartPrepared || isPastTravel(this.now(), status.travelDate))
      throw new HttpError("The chart is already prepared, so the status is final", 422);

    const where = { userId_pnrHash: { userId, pnrHash } };
    const existing = await prisma.trackedPnr.findUnique({ where, select: TRACK_PUBLIC_SELECT });
    if (existing?.active) return { track: existing, created: false };

    const data = {
      trainNumber: status.trainNumber,
      trainName: status.trainName,
      fromStation: status.from,
      toStation: status.to,
      travelDate: toDbDate(status.travelDate),
      travelClass: status.travelClass,
      quota: status.quota,
      wlType: wlTypeOf(passenger.status),
      originalWlPosition: positionOf(passenger.status),
      pnrEncrypted: encryptPnr(pnr),
      active: true,
    };
    const track = await prisma.trackedPnr.upsert({
      where,
      create: { userId, pnrHash, ...data },
      update: data,
      include: { user: true },
    });
    await this.observe(track, status);
    return {
      track: await prisma.trackedPnr.findUniqueOrThrow({ where: { id: track.id }, select: TRACK_PUBLIC_SELECT }),
      created: true,
    };
  }

  /** One scheduled check. Provider failures other than "PNR gone" are rethrown so the job can retry. */
  async pollTrack(trackId: string): Promise<PollResult> {
    const track = await this.deps.prisma.trackedPnr.findUnique({ where: { id: trackId }, include: { user: true } });
    if (!track || !track.active || !track.pnrEncrypted) return "skipped";

    let status: PnrStatus;
    try {
      ({ status } = await this.deps.lookup.lookup(decryptPnr(track.pnrEncrypted)));
    } catch (err) {
      if (err instanceof PnrNotFoundError) {
        await this.end(track.id);
        return "ended";
      }
      throw err;
    }
    const { final } = await this.observe(track, status);
    return final ? "ended" : "polled";
  }

  /**
   * Claims tracks that are due and pushes their nextPollAt forward by a lease.
   * A successful poll then sets the real next time; if the poll job dies, the
   * track becomes due again once the lease expires. This stops a scan from
   * queueing the same track twice and stops a failed track from being stuck.
   * Returns the claimed ids with the lease time (unique per claim, used as job id).
   */
  async claimDueTracks(limit = 200, leaseMinutes = 30) {
    const { prisma } = this.deps;
    const now = this.now();
    const due = await prisma.trackedPnr.findMany({
      where: { active: true, nextPollAt: { lte: now } },
      select: { id: true },
      orderBy: { nextPollAt: "asc" },
      take: limit,
    });
    if (due.length === 0) return [];

    const leaseUntil = new Date(now.getTime() + leaseMinutes * 60_000);
    const claimed: { id: string; leaseUntil: Date }[] = [];
    for (const { id } of due) {
      // Conditional update: only one concurrent scanner can win each track.
      const { count } = await prisma.trackedPnr.updateMany({
        where: { id, active: true, nextPollAt: { lte: now } },
        data: { nextPollAt: leaseUntil },
      });
      if (count === 1) claimed.push({ id, leaseUntil });
    }
    return claimed;
  }

  async listTracks(userId: string) {
    return this.deps.prisma.trackedPnr.findMany({
      where: { userId },
      select: TRACK_PUBLIC_SELECT,
      orderBy: { createdAt: "desc" },
    });
  }

  async history(userId: string, trackId: string) {
    const { prisma } = this.deps;
    const track = await prisma.trackedPnr.findFirst({ where: { id: trackId, userId }, select: TRACK_PUBLIC_SELECT });
    if (!track) throw new HttpError("Track not found", 404);
    const snapshots = await prisma.pnrSnapshot.findMany({
      where: { trackedPnrId: trackId },
      orderBy: { checkedAt: "asc" },
      select: {
        checkedAt: true, statusKind: true, wlType: true, wlPosition: true,
        probability: true, chartPrepared: true, daysToTravel: true,
      },
    });
    return { track, snapshots };
  }

  /**
   * Saves what the user says happened to their ticket. Only the owner can answer, and only once the
   * travel date has passed. The user's word replaces any automatic result, because the railway
   * status we last saw (for example "chart prepared") isn't always the final outcome.
   */
  async recordFeedback(userId: string, trackId: string, result: OutcomeResult) {
    const { prisma } = this.deps;
    const track = await prisma.trackedPnr.findFirst({ where: { id: trackId, userId }, select: { id: true, travelDate: true, currentStatus: true } });
    if (!track) throw new HttpError("Track not found", 404);
    if (!isPastTravel(this.now(), track.travelDate.toISOString().slice(0, 10)))
      throw new HttpError("You can tell us how it turned out once the travel date has passed", 409);
    return prisma.outcome.upsert({
      where: { trackedPnrId: track.id },
      create: { trackedPnrId: track.id, result, source: "USER", finalStatus: track.currentStatus },
      update: { result, source: "USER" },
      select: { result: true, source: true },
    });
  }

  /**
   * Asks Telegram users "did your ticket confirm?" once per ticket, a day or more after the travel date.
   * Skips tickets the user already answered, and tickets older than `maxAgeDays` so a backlog isn't sent at once.
   * Returns how many prompts were delivered.
   */
  async sendFeedbackPrompts(limit = 50, maxAgeDays = 30): Promise<number> {
    const { prisma, notifier } = this.deps;
    const now = this.now();
    const today = toDbDate(now.toISOString().slice(0, 10));
    const oldest = new Date(today.getTime() - maxAgeDays * 86_400_000);
    const due = await prisma.trackedPnr.findMany({
      where: {
        feedbackAskedAt: null,
        travelDate: { lt: today, gte: oldest },
        OR: [{ outcome: null }, { outcome: { source: "API" } }],
        user: { telegramId: { not: null }, notifyTelegram: true },
      },
      include: { user: true },
      orderBy: { travelDate: "asc" },
      take: limit,
    });

    let sent = 0;
    for (const t of due) {
      // Mark first: if two scans overlap, only one wins the claim, so nobody is asked twice.
      const claim = await prisma.trackedPnr.updateMany({ where: { id: t.id, feedbackAskedAt: null }, data: { feedbackAskedAt: now } });
      if (claim.count === 0) continue;
      const route = t.fromStation && t.toStation ? ` (${t.fromStation} → ${t.toStation})` : "";
      const message = `🚆 ${t.trainNumber} ${t.trainName ?? ""}`.trim() + ` on ${t.travelDate.toISOString().slice(0, 10)}${route}\n\nDid your ticket get confirmed? One tap helps us make better predictions.`;
      try {
        const channels = await notifier.send(t.user, message, {
          buttons: (["CONFIRMED", "RAC", "WAITLISTED", "CANCELLED"] as const).map((r) => ({ text: FEEDBACK_LABELS[r], data: feedbackCallback(t.id, r) })),
        });
        if (channels.length > 0) sent++;
      } catch (err) {
        this.logError(`Feedback prompt failed for track ${t.id}`, err);
      }
    }
    return sent;
  }

  async stopTrack(userId: string, trackId: string) {
    const { count } = await this.deps.prisma.trackedPnr.updateMany({
      where: { id: trackId, userId },
      data: { active: false, nextPollAt: null, pnrEncrypted: null },
    });
    if (count === 0) throw new HttpError("Track not found", 404);
  }

  private async end(trackId: string) {
    await this.deps.prisma.trackedPnr.update({
      where: { id: trackId },
      data: { active: false, nextPollAt: null, pnrEncrypted: null },
    });
  }

  /** Records one observation: snapshot, prediction log, schedule, outcome, then alerts. */
  private async observe(track: TrackWithUser, status: PnrStatus) {
    const { prisma } = this.deps;
    const now = this.now();
    const passenger = pickTicketPassenger(status);
    if (!passenger) throw new HttpError("This PNR has no passengers", 422);

    const s = passenger.status;
    const input = predictionInput(status, passenger);
    const prediction = input ? predict(input, now) : null;
    const probability = s.kind === "CNF" ? 1 : (prediction?.probability ?? null);
    const next: TicketState = {
      kind: s.kind,
      position: positionOf(s),
      probability,
      chartPrepared: status.chartPrepared,
      rawStatus: passenger.rawCurrentStatus,
    };

    const last = await prisma.pnrSnapshot.findFirst({ where: { trackedPnrId: track.id }, orderBy: { checkedAt: "desc" } });
    const prev: TicketState | null = last && {
      kind: last.statusKind,
      position: last.wlPosition,
      probability: last.probability,
      chartPrepared: last.chartPrepared,
      rawStatus: last.rawStatus,
    };
    const changes = detectChanges(prev, next, track.user.alertThreshold);

    const final = s.kind === "CNF" || status.chartPrepared || isPastTravel(now, status.travelDate);
    const outcome = final ? OUTCOME[s.kind] : undefined;

    await prisma.$transaction([
      prisma.pnrSnapshot.create({
        data: {
          trackedPnrId: track.id,
          checkedAt: now,
          rawStatus: next.rawStatus,
          statusKind: s.kind,
          wlType: wlTypeOf(s),
          wlPosition: next.position,
          daysToTravel: daysBetween(status.travelDate, now),
          chartPrepared: status.chartPrepared,
          probability,
          modelVersion: prediction?.modelVersion ?? null,
        },
      }),
      ...(prediction && input
        ? [
            prisma.predictionLog.create({
              data: {
                createdAt: now,
                source: "TRACK",
                trackedPnrId: track.id,
                inputs: input,
                probability: prediction.probability,
                rangeLow: prediction.range[0],
                rangeHigh: prediction.range[1],
                modelVersion: prediction.modelVersion,
              },
            }),
          ]
        : []),
      prisma.trackedPnr.update({
        where: { id: track.id },
        data: {
          currentStatus: next.rawStatus,
          lastProbability: probability,
          chartPrepared: status.chartPrepared,
          lastPolledAt: now,
          nextPollAt: final ? null : computeNextPoll(now, status.travelDate, status.chartPrepared),
          ...(final ? { active: false, pnrEncrypted: null } : {}),
        },
      }),
      ...(outcome
        ? [
            prisma.outcome.upsert({
              where: { trackedPnrId: track.id },
              create: { trackedPnrId: track.id, result: outcome, source: "API", finalStatus: next.rawStatus },
              update: { result: outcome, finalStatus: next.rawStatus },
            }),
          ]
        : []),
    ]);

    for (const change of changes) await this.notify(track, status, change);
    return { changes, final };
  }

  /** Alerts never fail the poll: a delivery error is logged, the snapshot is already saved. */
  private async notify(track: TrackWithUser, status: PnrStatus, change: DetectedChange) {
    const message = `${status.trainNumber} ${status.trainName} · ${status.travelDate}\n${change.message}`;
    try {
      const channels = await this.deps.notifier.send(track.user, message);
      if (channels.length === 0) return;
      await this.deps.prisma.alert.createMany({
        data: channels.map((channel) => ({
          userId: track.userId,
          trackedPnrId: track.id,
          type: change.type as AlertType,
          channel,
          message,
        })),
      });
    } catch (err) {
      this.logError(`Alert delivery failed for track ${track.id}`, err);
    }
  }
}

import { describe, expect, it } from "vitest";
import { computeNextPoll, isPastTravel, pollIntervalHours } from "./schedule.js";
import { detectChanges, type TicketState } from "./changes.js";

describe("smart polling schedule", () => {
  it("polls less often far from travel", () => {
    expect(pollIntervalHours(30)).toBe(24);
    expect(pollIntervalHours(16)).toBe(24);
    expect(pollIntervalHours(15)).toBe(6);
    expect(pollIntervalHours(3)).toBe(6);
    expect(pollIntervalHours(2)).toBe(2);
    expect(pollIntervalHours(0)).toBe(2);
  });
  const now = new Date("2026-12-09T10:00:00Z");
  it("schedules the next poll", () => {
    expect(computeNextPoll(now, "2026-12-27", false)?.toISOString()).toBe("2026-12-10T10:00:00.000Z");
    expect(computeNextPoll(now, "2026-12-10", false)?.toISOString()).toBe("2026-12-09T12:00:00.000Z");
  });
  it("stops after charting or once the travel date has passed", () => {
    expect(computeNextPoll(now, "2026-12-27", true)).toBeNull();
    expect(computeNextPoll(now, "2026-12-08", false)).toBeNull();
    expect(isPastTravel(now, "2026-12-09")).toBe(false);
  });
});

const wl = (position: number, probability: number, chartPrepared = false): TicketState => ({
  kind: "WL", position, probability, chartPrepared, rawStatus: `GNWL/${position}`,
});

describe("detectChanges", () => {
  it("never alerts on the first observation", () => {
    expect(detectChanges(null, wl(10, 0.5), 10)).toEqual([]);
  });
  it("no change, no alert", () => {
    expect(detectChanges(wl(10, 0.5), wl(10, 0.52), 10)).toEqual([]);
  });
  it("WL movement and a big odds jump", () => {
    expect(detectChanges(wl(20, 0.4), wl(8, 0.62), 10).map((c) => c.type)).toEqual(["WL_MOVED", "ODDS_CHANGED"]);
  });
  it("respects the user's threshold", () => {
    expect(detectChanges(wl(10, 0.4), wl(10, 0.47), 5).map((c) => c.type)).toEqual(["ODDS_CHANGED"]);
    expect(detectChanges(wl(10, 0.4), wl(10, 0.47), 10)).toEqual([]);
  });
  it("confirmation replaces the odds alert", () => {
    const cnf: TicketState = { kind: "CNF", position: null, probability: 1, chartPrepared: false, rawStatus: "CNF/B2/12/LB" };
    expect(detectChanges(wl(3, 0.7), cnf, 10).map((c) => c.type)).toEqual(["CONFIRMED"]);
  });
  it("WL to RAC", () => {
    const rac: TicketState = { kind: "RAC", position: 5, probability: 0.9, chartPrepared: false, rawStatus: "RAC/5" };
    expect(detectChanges(wl(3, 0.7), rac, 30).map((c) => c.type)).toEqual(["MOVED_TO_RAC"]);
  });
  it("chart prepared", () => {
    const changes = detectChanges(wl(3, 0.7), wl(3, 0.7, true), 10);
    expect(changes.map((c) => c.type)).toEqual(["CHART_PREPARED"]);
    expect(changes[0]!.message).toContain("WL 3");
  });
});

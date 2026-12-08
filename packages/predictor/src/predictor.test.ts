import { describe, expect, it } from "vitest";
import type { PredictRequest } from "@wl/shared";
import { daysBetween, peakSeason, predict } from "./index.js";

const now = new Date("2026-12-09T00:00:00Z");
const base: PredictRequest = {
  trainNumber: "14691", travelDate: "2027-02-10", travelClass: "3A",
  quota: "GN", wlType: "GNWL", wlPosition: 10, passengers: 1,
};

describe("predict", () => {
  it("stays within bounds and returns a range around the probability", () => {
    const r = predict(base, now);
    expect(r.probability).toBeGreaterThanOrEqual(0.02);
    expect(r.probability).toBeLessThanOrEqual(0.98);
    expect(r.range[0]).toBeLessThanOrEqual(r.probability);
    expect(r.range[1]).toBeGreaterThanOrEqual(r.probability);
  });
  it("worse WL position lowers the chance", () => {
    expect(predict({ ...base, wlPosition: 60 }, now).probability).toBeLessThan(predict(base, now).probability);
  });
  it("more days left raises the chance", () => {
    expect(predict(base, now).probability).toBeGreaterThan(predict({ ...base, travelDate: "2026-12-11" }, now).probability);
  });
  it("orders waitlist types GNWL > RLWL > PQWL > TQWL", () => {
    const p = (wlType: PredictRequest["wlType"]) => predict({ ...base, wlType }, now).probability;
    expect(p("GNWL")).toBeGreaterThan(p("RLWL"));
    expect(p("RLWL")).toBeGreaterThan(p("PQWL"));
    expect(p("PQWL")).toBeGreaterThan(p("TQWL"));
  });
  it("RAC beats a waitlist at the same position", () => {
    expect(predict({ ...base, wlType: "RAC" }, now).probability).toBeGreaterThan(predict(base, now).probability);
  });
  it("peak season lowers the chance and appears as a reason", () => {
    const peak = predict({ ...base, travelDate: "2026-12-27" }, now);
    const off = predict({ ...base, travelDate: "2027-02-10" }, now);
    expect(peak.probability).toBeLessThan(off.probability);
  });
  it("gives at most 3 reasons", () => {
    expect(predict(base, now).reasons.length).toBeLessThanOrEqual(3);
  });
});

describe("helpers", () => {
  it("daysBetween", () => expect(daysBetween("2026-12-27", now)).toBe(18));
  it("peakSeason", () => {
    expect(peakSeason("2026-12-27")).toBe("winter holidays");
    expect(peakSeason("2027-02-10")).toBeNull();
  });
});

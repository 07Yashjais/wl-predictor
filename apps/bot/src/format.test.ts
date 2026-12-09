import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit.js";
import { formatDate, formatTrackList } from "./format.js";
import { PNR_RE } from "./handlers.js";

describe("format", () => {
  it("formats ISO dates for humans", () => {
    expect(formatDate("2026-12-27")).toBe("27 Dec 2026");
    expect(formatDate("2027-01-05")).toBe("5 Jan 2027");
  });

  it("numbers tracks so /stop can refer to them", () => {
    const text = formatTrackList([
      { trainNumber: "12301", trainName: "HOWRAH RAJDHANI", travelDate: new Date("2026-12-27"), currentStatus: "GNWL/18", lastProbability: 0.62 },
      { trainNumber: "14691", trainName: null, travelDate: new Date("2026-12-30"), currentStatus: null, lastProbability: null },
    ]);
    expect(text).toContain("1. 12301 HOWRAH RAJDHANI · 27 Dec 2026");
    expect(text).toContain("GNWL/18 · 62% chance");
    expect(text).toContain("2. 14691 · 30 Dec 2026");
    expect(text).toContain("status pending");
  });
});

describe("PNR_RE", () => {
  it("finds exactly 10 digits inside a message", () => {
    expect(PNR_RE.exec("my pnr is 4409876543 pls")?.[1]).toBe("4409876543");
    expect(PNR_RE.exec("12345678901")).toBeNull();
    expect(PNR_RE.exec("123456789")).toBeNull();
  });
});

describe("RateLimiter", () => {
  it("allows max hits per window per key", () => {
    let t = 0;
    const rl = new RateLimiter(2, 60_000, () => t);
    expect(rl.allow("a")).toBe(true);
    expect(rl.allow("a")).toBe(true);
    expect(rl.allow("a")).toBe(false);
    expect(rl.allow("b")).toBe(true);
    t = 60_001;
    expect(rl.allow("a")).toBe(true);
  });
});

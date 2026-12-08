import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/confirmed.json" with { type: "json" };
import { normalize, parseJourneyDate } from "./rapidapi.js";
import { parseStatus } from "./status-parser.js";
import { PnrNotFoundError, ProviderError } from "../lib/errors.js";

describe("normalize (real response shape)", () => {
  it("maps a confirmed ticket", () => {
    const s = normalize(fixture);
    expect(s).toMatchObject({ trainNumber: "14691", travelDate: "2026-12-27", travelClass: "SL", quota: "GN", chartPrepared: false });
    expect(s.passengers.map((p) => p.status.kind)).toEqual(["CNF", "CNF"]);
  });
  it("throws PnrNotFoundError for flushed PNRs", () => {
    expect(() => normalize({ success: false, message: "FLUSHED PNR / PNR NOT YET GENERATED" })).toThrow(PnrNotFoundError);
  });
  it("throws ProviderError for unexpected shapes", () => {
    expect(() => normalize({ nope: true })).toThrow(ProviderError);
  });
});

describe("parseJourneyDate", () => {
  it("parses without timezone shifts", () => expect(parseJourneyDate("Dec 7, 2026 11:45:00 PM")).toBe("2026-12-07"));
});

describe("parseStatus", () => {
  it("CNF", () => expect(parseStatus("CNF/S4/42/MB")).toEqual({ kind: "CNF" }));
  it("GNWL/37", () => expect(parseStatus("GNWL/37")).toEqual({ kind: "WL", wlType: "GNWL", position: 37 }));
  it("plain WL uses the fallback number", () => expect(parseStatus("WL", 21)).toEqual({ kind: "WL", wlType: "GNWL", position: 21 }));
  it("RLWL alias RSWL", () => expect(parseStatus("RSWL/5")).toMatchObject({ wlType: "RLWL", position: 5 }));
  it("RAC", () => expect(parseStatus("RAC/12")).toEqual({ kind: "RAC", position: 12 }));
  it("cancelled -> OTHER", () => expect(parseStatus("CAN").kind).toBe("OTHER"));
});

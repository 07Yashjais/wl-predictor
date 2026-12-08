import { describe, expect, it } from "vitest";
import { pickTicketPassenger, predictionInput } from "./ticket.js";
import type { PnrStatus } from "./providers/types.js";

const status = (passengers: PnrStatus["passengers"], travelClass = "3A"): PnrStatus => ({
  trainNumber: "12301", trainName: "X", travelDate: "2027-02-10", from: "A", to: "B", boardingPoint: "A",
  travelClass, quota: "GN", chartPrepared: false, passengers, fetchedAt: "",
});
const cnf = { serial: 1, rawCurrentStatus: "CNF/B1/1/LB", status: { kind: "CNF" as const } };
const wl = { serial: 2, rawCurrentStatus: "GNWL/9", status: { kind: "WL" as const, wlType: "GNWL" as const, position: 9 } };
const rac = { serial: 3, rawCurrentStatus: "RAC/4", status: { kind: "RAC" as const, position: 4 } };

describe("pickTicketPassenger", () => {
  it("prefers WL, then RAC, then the first", () => {
    expect(pickTicketPassenger(status([cnf, rac, wl]))?.serial).toBe(2);
    expect(pickTicketPassenger(status([cnf, rac]))?.serial).toBe(3);
    expect(pickTicketPassenger(status([cnf]))?.serial).toBe(1);
  });
});

describe("predictionInput", () => {
  it("builds input for WL and RAC", () => {
    expect(predictionInput(status([wl]), wl)).toMatchObject({ wlType: "GNWL", wlPosition: 9, travelClass: "3A" });
    expect(predictionInput(status([rac]), rac)).toMatchObject({ wlType: "RAC", wlPosition: 4 });
  });
  it("returns null for CNF or an unknown class", () => {
    expect(predictionInput(status([cnf]), cnf)).toBeNull();
    expect(predictionInput(status([wl], "FC"), wl)).toBeNull();
  });
});

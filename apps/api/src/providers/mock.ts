import { PnrNotFoundError } from "../lib/errors.js";
import type { PnrProvider, PnrStatus } from "./types.js";

/** Deterministic fake data: the last digit of the PNR picks the scenario. */
export class MockPnrProvider implements PnrProvider {
  async getStatus(pnr: string): Promise<PnrStatus> {
    const d = Number(pnr.at(-1));
    if (d === 0) throw new PnrNotFoundError("FLUSHED PNR / PNR NOT YET GENERATED");
    const wl = d >= 3;
    const types = ["GNWL", "RLWL", "PQWL", "TQWL"] as const;
    return {
      trainNumber: "12301", trainName: "HOWRAH RAJDHANI", travelDate: "2026-12-27",
      from: "NDLS", to: "HWH", boardingPoint: "NDLS", travelClass: "3A", quota: "GN",
      chartPrepared: false,
      passengers: [
        wl
          ? { serial: 1, rawCurrentStatus: `${types[d % 4]}/${d * 6}`, status: { kind: "WL", wlType: types[d % 4]!, position: d * 6 } }
          : { serial: 1, rawCurrentStatus: "CNF/B2/12/LB", status: { kind: "CNF" } },
      ],
      fetchedAt: new Date().toISOString(),
    };
  }
}

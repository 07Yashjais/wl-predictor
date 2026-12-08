import type { PredictRequest } from "@wl/shared";

export type ParsedStatus =
  | { kind: "CNF" }
  | { kind: "RAC"; position: number | null }
  | { kind: "WL"; wlType: Exclude<PredictRequest["wlType"], "RAC">; position: number }
  | { kind: "OTHER"; raw: string };

export interface PnrPassenger {
  serial: number;
  rawCurrentStatus: string;
  status: ParsedStatus;
}

/** Provider-independent view of a PNR. */
export interface PnrStatus {
  trainNumber: string;
  trainName: string;
  travelDate: string; // YYYY-MM-DD
  from: string;
  to: string;
  boardingPoint: string;
  travelClass: string;
  quota: string;
  chartPrepared: boolean;
  passengers: PnrPassenger[];
  fetchedAt: string;
}

export interface PnrProvider {
  getStatus(pnr: string): Promise<PnrStatus>;
}

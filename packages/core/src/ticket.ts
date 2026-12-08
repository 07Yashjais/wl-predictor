import { CLASSES, QUOTAS, type PredictRequest } from "@wl/shared";
import type { PnrPassenger, PnrStatus } from "./providers/types.js";

/**
 * A ticket is tracked as a whole. Passengers on one PNR normally move together,
 * so we follow the first waitlisted passenger, else the first RAC one, else the first.
 */
export function pickTicketPassenger(status: PnrStatus): PnrPassenger | undefined {
  return (
    status.passengers.find((p) => p.status.kind === "WL") ??
    status.passengers.find((p) => p.status.kind === "RAC") ??
    status.passengers[0]
  );
}

/** Builds predictor input for a passenger, or null when there is nothing to predict (CNF, unknown class...). */
export function predictionInput(status: PnrStatus, passenger: PnrPassenger): PredictRequest | null {
  const travelClass = CLASSES.find((c) => c === status.travelClass);
  if (!travelClass) return null;
  const quota = QUOTAS.find((q) => q === status.quota) ?? "GN";
  const s = passenger.status;

  let wlType: PredictRequest["wlType"];
  let wlPosition: number;
  if (s.kind === "WL") {
    wlType = s.wlType;
    wlPosition = s.position;
  } else if (s.kind === "RAC" && s.position) {
    wlType = "RAC";
    wlPosition = s.position;
  } else {
    return null;
  }

  return {
    trainNumber: status.trainNumber,
    travelDate: status.travelDate,
    travelClass,
    quota,
    wlType,
    wlPosition: Math.min(500, wlPosition),
    passengers: Math.min(6, Math.max(1, status.passengers.length)),
  };
}

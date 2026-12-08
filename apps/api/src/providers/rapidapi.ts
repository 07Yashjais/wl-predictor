import { z } from "zod";
import { PnrNotFoundError, ProviderError } from "../lib/errors.js";
import { parseStatus } from "./status-parser.js";
import type { PnrProvider, PnrStatus } from "./types.js";

const passengerSchema = z.object({
  passengerSerialNumber: z.number(),
  currentStatus: z.string(),
  currentStatusDetails: z.string().optional(),
  currentBerthNo: z.number().optional(),
});

const responseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  data: z
    .object({
      dateOfJourney: z.string(),
      trainNumber: z.string(),
      trainName: z.string(),
      sourceStation: z.string(),
      destinationStation: z.string(),
      boardingPoint: z.string(),
      journeyClass: z.string(),
      quota: z.string(),
      chartStatus: z.string(),
      passengerList: z.array(passengerSchema),
    })
    .optional(),
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 27, 2026 7:00:00 AM" -> "2026-12-27" (parsed by hand to avoid timezone shifts). */
export function parseJourneyDate(s: string): string {
  const m = /^([A-Za-z]{3})\w*\s+(\d{1,2}),\s*(\d{4})/.exec(s);
  const month = m ? MONTHS.indexOf(m[1]!) : -1;
  if (!m || month < 0) throw new ProviderError(`Unexpected date format: ${s}`);
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2]!.padStart(2, "0")}`;
}

export function normalize(json: unknown, now = new Date()): PnrStatus {
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) throw new ProviderError("Unexpected response from PNR provider");
  const { success, message, data } = parsed.data;

  if (!success || !data) {
    const msg = message ?? "PNR lookup failed";
    if (/invalid|flushed|not yet generated/i.test(msg)) throw new PnrNotFoundError(msg);
    throw new ProviderError(msg);
  }
  return {
    trainNumber: data.trainNumber,
    trainName: data.trainName,
    travelDate: parseJourneyDate(data.dateOfJourney),
    from: data.sourceStation,
    to: data.destinationStation,
    boardingPoint: data.boardingPoint,
    travelClass: data.journeyClass,
    quota: data.quota,
    chartPrepared: /prepared/i.test(data.chartStatus) && !/not/i.test(data.chartStatus),
    passengers: data.passengerList.map((p) => {
      const raw = p.currentStatusDetails || p.currentStatus;
      return { serial: p.passengerSerialNumber, rawCurrentStatus: raw, status: parseStatus(raw, p.currentBerthNo ?? 0) };
    }),
    fetchedAt: now.toISOString(),
  };
}

export class RapidApiPnrProvider implements PnrProvider {
  constructor(private key: string, private host: string) {}

  async getStatus(pnr: string): Promise<PnrStatus> {
    let res: Response;
    try {
      res = await fetch(`https://${this.host}/getPNRStatus/${pnr}`, {
        headers: { "x-rapidapi-key": this.key, "x-rapidapi-host": this.host },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ProviderError("PNR provider unreachable");
    }
    if (res.status === 429) throw new ProviderError("PNR provider rate limit reached");
    if (!res.ok) throw new ProviderError(`PNR provider returned HTTP ${res.status}`);
    return normalize(await res.json());
  }
}

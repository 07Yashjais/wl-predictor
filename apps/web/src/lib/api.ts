import type { PredictRequest, PredictResponse } from "@wl/shared";

export type { PredictRequest, PredictResponse };

export interface PnrCheckPassenger {
  serial: number;
  currentStatus: string;
  status: { kind: "CNF" | "RAC" | "WL" | "OTHER" };
  prediction: PredictResponse | null;
}

export interface PnrCheckResponse {
  cached: boolean;
  journey: {
    trainNumber: string;
    trainName: string;
    travelDate: string;
    from: string;
    to: string;
    boardingPoint: string;
    travelClass: string;
    quota: string;
    chartPrepared: boolean;
  };
  passengers: PnrCheckPassenger[];
}

/** An error whose message is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const FRIENDLY: Record<number, string> = {
  404: "We couldn't find that PNR. Very old PNRs are removed, and new ones can take a few minutes to appear.",
  429: "Too many requests. Please wait a minute and try again.",
  502: "The PNR service isn't responding right now. Please try again in a few minutes.",
};

// Same-origin: Next.js forwards /api/* to the Fastify API (see next.config.ts).
async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  if (res.ok) return (await res.json()) as T;

  const data = (await res.json().catch(() => ({}))) as { message?: string };
  const message =
    FRIENDLY[res.status] ??
    (res.status < 500 && data.message ? data.message : "Something went wrong on our side. Please try again.");
  throw new ApiError(message, res.status);
}

export const checkPnr = (pnr: string) => post<PnrCheckResponse>("/pnr/check", { pnr });
export const predictManual = (req: PredictRequest) => post<PredictResponse>("/predict", req);

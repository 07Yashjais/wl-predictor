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
  429: "Too many requests. Please wait a minute and try again.",
  502: "The PNR service isn't responding right now. Please try again in a few minutes.",
};
/** For calls that look up a PNR: a 404 means the PNR, not a page. */
const PNR_FRIENDLY: Record<number, string> = {
  ...FRIENDLY,
  404: "We couldn't find that PNR. Very old PNRs are removed, and new ones can take a few minutes to appear.",
};

// Same-origin: Next.js forwards /api/* to the Fastify API (see next.config.ts), so the login cookie is sent.
async function request<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown,
  friendly: Record<number, string> = FRIENDLY,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  if (res.ok) return (await res.json()) as T;

  const data = (await res.json().catch(() => ({}))) as { message?: string };
  const message =
    friendly[res.status] ??
    (res.status < 500 && data.message ? data.message : "Something went wrong on our side. Please try again.");
  throw new ApiError(message, res.status);
}

const post = <T,>(path: string, body: unknown, friendly?: Record<number, string>) =>
  request<T>("POST", path, body, friendly);

export const checkPnr = (pnr: string) => post<PnrCheckResponse>("/pnr/check", { pnr }, PNR_FRIENDLY);
export const predictManual = (req: PredictRequest) => post<PredictResponse>("/predict", req);

export interface Me {
  id: string;
  email: string | null;
  name: string | null;
  telegramLinked: boolean;
}

/** The logged-in user, or null when not logged in. Never throws for "not logged in". */
export async function getMe(): Promise<Me | null> {
  const res = await fetch("/api/auth/me", { credentials: "same-origin" }).catch(() => null);
  if (!res || res.status === 401) return null;
  if (!res.ok) return null;
  return (await res.json()) as Me;
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
}

/** Whether the server has Google login configured. Defaults to false if the server can't be reached. */
export async function googleEnabled(): Promise<boolean> {
  const res = await fetch("/api/auth/providers").catch(() => null);
  if (!res?.ok) return false;
  return ((await res.json()) as { google?: boolean }).google === true;
}

/** Whether the server can link Telegram accounts (it needs the bot's username). */
export async function telegramEnabled(): Promise<boolean> {
  const res = await fetch("/api/auth/providers").catch(() => null);
  if (!res?.ok) return false;
  return ((await res.json()) as { telegram?: boolean }).telegram === true;
}

/** Starts linking: returns a t.me URL that completes the link when the user presses Start in the bot. */
export const startTelegramLink = () => request<{ url: string; expiresAt: string }>("POST", "/auth/telegram-link", {});
/** Tells us how a ticket turned out. Only allowed once the travel date has passed. */
export const sendFeedback = (trackId: string, result: OutcomeResult) => request<Outcome>("POST", "/feedback", { trackId, result });

/** Permanently erases the logged-in user's account and all data. */
export const deleteAccount = () => request<void>("DELETE", "/account");
export const unlinkTelegram = () => request<void>("DELETE", "/auth/telegram");

export type StatusKind = "CNF" | "RAC" | "WL" | "OTHER";

export type OutcomeResult = "CONFIRMED" | "RAC" | "WAITLISTED" | "CANCELLED";
/** How a ticket turned out, and who said so: the railway data (API) or the user. */
export interface Outcome {
  result: OutcomeResult;
  source: "API" | "USER";
}

/** A tracked ticket, as GET /tracks returns it. Dates are ISO strings. */
export interface Track {
  id: string;
  trainNumber: string;
  trainName: string;
  fromStation: string;
  toStation: string;
  travelDate: string;
  travelClass: string;
  quota: string;
  wlType: string | null;
  originalWlPosition: number | null;
  currentStatus: string | null;
  lastProbability: number | null;
  chartPrepared: boolean;
  active: boolean;
  nextPollAt: string | null;
  lastPolledAt: string | null;
  createdAt: string;
  outcome: Outcome | null;
}

/** One check of a tracked ticket. */
export interface Snapshot {
  checkedAt: string;
  statusKind: StatusKind;
  wlType: string | null;
  wlPosition: number | null;
  probability: number | null;
  chartPrepared: boolean;
  daysToTravel: number;
}

export const listTracks = () => request<Track[]>("GET", "/tracks");
export const trackHistory = (id: string) =>
  request<{ track: Track; snapshots: Snapshot[] }>("GET", `/tracks/${encodeURIComponent(id)}/history`);
export const startTrack = (pnr: string) => post<Track>("/tracks", { pnr }, PNR_FRIENDLY);
export const stopTrack = (id: string) => request<void>("DELETE", `/tracks/${encodeURIComponent(id)}`);

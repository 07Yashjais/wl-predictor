"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, BellIcon, CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon, LockIcon, SendIcon, TicketIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, checkPnr, getMe, googleEnabled, startTrack, type PnrCheckResponse } from "@/lib/api";
import { pct } from "@/lib/format";
import { T, useT } from "@/lib/i18n";
import { TELEGRAM_URL } from "@/lib/site";
import { GoogleLoginLink } from "./auth-bar";
import { PredictionResult } from "./result-card";
import { StatusPill } from "./status-pill";
import { TicketCard } from "./ticket-card";

export function PnrCheck() {
  const t = useT();
  const [pnr, setPnr] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ pnr: string; data: PnrCheckResponse } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{10}$/.test(pnr)) return setError(t("A PNR is exactly 10 digits."));
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult({ pnr, data: await checkPnr(pnr) });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Something went wrong. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <Label htmlFor="pnr" className="text-sm font-medium">
          <T>Your 10-digit PNR</T>
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <TicketIcon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id="pnr"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 8830983922"
              maxLength={10}
              value={pnr}
              onChange={(e) => setPnr(e.target.value.replace(/\D/g, ""))}
              aria-invalid={!!error || undefined}
              aria-describedby="pnr-help"
              className="h-12 rounded-xl bg-background pl-11 text-lg tracking-[0.2em] tabular-nums"
            />
          </div>
          <Button type="submit" className="h-12 rounded-xl px-6 text-base" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircleIcon className="animate-spin" aria-hidden /> <T>Checking…</T>
              </>
            ) : (
              <>
                <T>Check my chance</T> <ArrowRightIcon aria-hidden />
              </>
            )}
          </Button>
        </div>
        <p id="pnr-help" className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <LockIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <T>Find it at the top left of your ticket or in the booking SMS. We never store it in readable form.</T>
        </p>
      </form>

      {error && (
        <p role="alert" className="animate-fade-up flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}

      {loading && <ResultSkeleton />}
      {result && <PnrResult key={result.pnr} pnr={result.pnr} data={result.data} />}
    </div>
  );
}

/** Placeholder with the shape of the result, so the page doesn't jump when it arrives. */
function ResultSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-foreground/10" aria-hidden>
      <div className="skeleton h-36" />
      <div className="space-y-4 p-5">
        <div className="skeleton h-9 w-2/3 rounded-lg" />
        <div className="flex items-center gap-5">
          <div className="skeleton size-[132px] rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-7 w-40 rounded-full" />
            <div className="skeleton h-4 w-full rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PnrResult({ pnr, data }: { pnr: string; data: PnrCheckResponse }) {
  const t = useT();
  const { journey: j, passengers } = data;
  // A ticket moves as one: explain the first waitlisted (or RAC) passenger, like the tracker does.
  const lead = passengers.find((p) => p.status.kind === "WL") ?? passengers.find((p) => p.prediction);
  const allConfirmed = passengers.every((p) => p.status.kind === "CNF");

  return (
    <TicketCard journey={{ ...j, travelDate: j.travelDate }}>
      <section aria-label="Passengers" className="space-y-2">
        <h3 className="text-sm font-medium text-muted-foreground"><T>Passengers</T></h3>
        <ul className="divide-y rounded-xl border text-sm">
          {passengers.map((p) => (
            <li key={p.serial} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <span className="text-muted-foreground">{t(`Passenger ${p.serial}`)}</span>
              <span className="flex items-center gap-2">
                {p.prediction && <span className="text-xs tabular-nums text-muted-foreground">{t(`${pct(p.prediction.probability)} chance`)}</span>}
                <StatusPill kind={p.status.kind} status={p.currentStatus} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      {allConfirmed && (
        <p className="flex items-center gap-2 rounded-xl bg-status-good/10 p-3.5 text-sm font-medium">
          <CircleCheckIcon className="size-5 shrink-0 text-status-good" aria-hidden /> <T>All passengers are confirmed. Have a good journey!</T>
        </p>
      )}
      {lead?.prediction && <PredictionResult prediction={lead.prediction} title={`Passenger ${lead.serial} · ${lead.currentStatus}`} />}

      {!allConfirmed && !j.chartPrepared && <TrackActions pnr={pnr} />}
    </TicketCard>
  );
}

type TrackState =
  | { kind: "checking" }
  | { kind: "logged-out"; canLogin: boolean }
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "tracked" }
  | { kind: "error"; message: string };

/** The "what next" box under a result: tinted so it reads as the call to action. */
function NextStep({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Track this ticket" className="space-y-3 rounded-xl border border-primary/15 bg-primary/[0.04] p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <BellIcon className="size-4 text-primary" aria-hidden /> <T>Don't keep refreshing</T>
        </h3>
        <p className="text-sm text-muted-foreground"><T>We re-check this ticket for you and tell you when the waitlist moves.</T></p>
      </div>
      {children}
    </section>
  );
}

/** Track on the website when logged in; otherwise offer login, with Telegram as the alternative. */
function TrackActions({ pnr }: { pnr: string }) {
  const [state, setState] = useState<TrackState>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await getMe();
      const next: TrackState = me ? { kind: "idle" } : { kind: "logged-out", canLogin: await googleEnabled() };
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onTrack() {
    setState({ kind: "saving" });
    try {
      await startTrack(pnr);
      setState({ kind: "tracked" });
    } catch (err) {
      setState({ kind: "error", message: err instanceof ApiError ? err.message : "Something went wrong. Please try again." });
    }
  }

  const telegram = (
    <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "h-11 w-full rounded-xl bg-background" })}>
      <SendIcon /> <T>Get alerts on Telegram when this changes</T>
    </a>
  );

  if (state.kind === "checking") return <NextStep>{telegram}</NextStep>;

  if (state.kind === "logged-out")
    return (
      <NextStep>
        {state.canLogin && (
          <>
            <GoogleLoginLink className="h-11 w-full rounded-xl" />
            <p className="text-center text-xs text-muted-foreground">
              <T>Log in to track this ticket here and see how the waitlist moves. Then check the PNR again.</T>
            </p>
          </>
        )}
        {telegram}
      </NextStep>
    );

  if (state.kind === "tracked")
    return (
      <div role="status" className="animate-fade-up flex items-center justify-between gap-3 rounded-xl border border-status-good/30 bg-status-good/10 p-4 text-sm">
        <span className="flex items-center gap-2">
          <CircleCheckIcon className="size-4 text-status-good" aria-hidden /> <T>Tracking started. We'll keep checking it.</T>
        </span>
        <Link href="/trips" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <T>My trips</T>
        </Link>
      </div>
    );

  return (
    <NextStep>
      <Button className="h-11 w-full rounded-xl text-base" onClick={onTrack} disabled={state.kind === "saving"}>
        {state.kind === "saving" ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : <BellIcon />} <T>Track this ticket</T>
      </Button>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Changes show up in My trips. For alerts on your phone, press “Connect Telegram” on the{" "}
        <Link href="/trips" className="underline underline-offset-2">
          <T>My trips</T>
        </Link>{" "}
        page.
      </p>
    </NextStep>
  );
}

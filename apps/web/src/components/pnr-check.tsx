"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellIcon, CircleCheckIcon, LoaderCircleIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, checkPnr, getMe, googleEnabled, startTrack, type PnrCheckResponse } from "@/lib/api";
import { formatDate, pct } from "@/lib/format";
import { TELEGRAM_URL } from "@/lib/site";
import { GoogleLoginLink } from "./auth-bar";
import { PredictionResult } from "./result-card";

export function PnrCheck() {
  const [pnr, setPnr] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ pnr: string; data: PnrCheckResponse } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{10}$/.test(pnr)) return setError("A PNR is exactly 10 digits.");
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult({ pnr, data: await checkPnr(pnr) });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-2" noValidate>
        <Label htmlFor="pnr">PNR number</Label>
        <div className="flex gap-2">
          <Input
            id="pnr"
            inputMode="numeric"
            autoComplete="off"
            placeholder="10-digit PNR"
            maxLength={10}
            value={pnr}
            onChange={(e) => setPnr(e.target.value.replace(/\D/g, ""))}
            aria-invalid={!!error || undefined}
            aria-describedby="pnr-help"
            className="h-10 text-lg tracking-widest"
          />
          <Button type="submit" className="h-10 px-5" disabled={loading}>
            {loading ? <LoaderCircleIcon className="animate-spin" aria-label="Checking" /> : "Check"}
          </Button>
        </div>
        <p id="pnr-help" className="text-xs text-muted-foreground">
          Find it at the top left of your ticket or in the booking SMS. We never store it in readable form.
        </p>
      </form>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {result && <PnrResult key={result.pnr} pnr={result.pnr} data={result.data} />}
    </div>
  );
}

function PnrResult({ pnr, data }: { pnr: string; data: PnrCheckResponse }) {
  const { journey: j, passengers } = data;
  // A ticket moves as one: explain the first waitlisted (or RAC) passenger, like the tracker does.
  const lead = passengers.find((p) => p.status.kind === "WL") ?? passengers.find((p) => p.prediction);
  const allConfirmed = passengers.every((p) => p.status.kind === "CNF");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {j.trainNumber} {j.trainName}
        </CardTitle>
        <CardDescription>
          {formatDate(j.travelDate)} · {j.from} → {j.to} · {j.travelClass} · {j.quota} quota
          <br />
          {j.chartPrepared ? "Chart prepared: this status is final." : "Chart not prepared yet."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <ul className="divide-y rounded-lg border text-sm">
          {passengers.map((p) => (
            <li key={p.serial} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>Passenger {p.serial}</span>
              <span className="font-medium">
                {p.currentStatus}
                {p.prediction && <span className="ml-2 font-normal text-muted-foreground">{pct(p.prediction.probability)}</span>}
              </span>
            </li>
          ))}
        </ul>

        {allConfirmed && <p className="text-sm">All passengers are confirmed. Have a good journey!</p>}
        {lead?.prediction && <PredictionResult prediction={lead.prediction} title={`Passenger ${lead.serial} · ${lead.currentStatus}`} />}

        {!allConfirmed && !j.chartPrepared && <TrackActions pnr={pnr} />}
      </CardContent>
    </Card>
  );
}

type TrackState =
  | { kind: "checking" }
  | { kind: "logged-out"; canLogin: boolean }
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "tracked" }
  | { kind: "error"; message: string };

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
    <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}>
      <BellIcon /> Get alerts on Telegram when this changes
    </a>
  );

  if (state.kind === "checking") return telegram;

  if (state.kind === "logged-out")
    return (
      <div className="space-y-2">
        {state.canLogin && (
          <>
            <GoogleLoginLink className="h-10 w-full" />
            <p className="text-center text-xs text-muted-foreground">
              Log in to track this ticket here and see how the waitlist moves. Then check the PNR again.
            </p>
          </>
        )}
        {telegram}
      </div>
    );

  if (state.kind === "tracked")
    return (
      <div role="status" className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
        <span className="flex items-center gap-2">
          <CircleCheckIcon className="size-4 text-status-good" aria-hidden /> Tracking started. We&apos;ll keep checking it.
        </span>
        <Link href="/trips" className={buttonVariants({ variant: "outline", size: "sm" })}>
          My trips
        </Link>
      </div>
    );

  return (
    <div className="space-y-2">
      <Button className="h-10 w-full" onClick={onTrack} disabled={state.kind === "saving"}>
        {state.kind === "saving" ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : <BellIcon />} Track this ticket
      </Button>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Changes show up in My trips. For alerts on your phone, also track it in the{" "}
        <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Telegram bot
        </a>
        .
      </p>
    </div>
  );
}

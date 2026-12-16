"use client";

import { useState } from "react";
import { BellIcon, LoaderCircleIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, checkPnr, type PnrCheckResponse } from "@/lib/api";
import { formatDate, pct } from "@/lib/format";
import { TELEGRAM_URL } from "@/lib/site";
import { PredictionResult } from "./result-card";

export function PnrCheck() {
  const [pnr, setPnr] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PnrCheckResponse | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{10}$/.test(pnr)) return setError("A PNR is exactly 10 digits.");
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await checkPnr(pnr));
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

      {result && <PnrResult data={result} />}
    </div>
  );
}

function PnrResult({ data }: { data: PnrCheckResponse }) {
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

        {!allConfirmed && !j.chartPrepared && (
          <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}>
            <BellIcon /> Get alerts on Telegram when this changes
          </a>
        )}
      </CardContent>
    </Card>
  );
}

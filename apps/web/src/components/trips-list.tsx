"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRingIcon, ChevronDownIcon, LoaderCircleIcon, LockIcon, TrainFrontIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ApiError, getMe, googleEnabled, listTracks, stopTrack, trackHistory, type Snapshot, type Track,
} from "@/lib/api";
import { formatDate, pct, verdict } from "@/lib/format";
import { fullTime } from "@/lib/history";
import { GoogleLoginLink } from "./auth-bar";
import { DeleteAccount } from "./delete-account";
import { FeedbackPrompt } from "./feedback-prompt";
import { TelegramCard } from "./telegram-card";
import { ProbabilityRing } from "./probability-ring";
import { TONE_ICON } from "./result-card";
import { WlHistoryChart } from "./wl-history-chart";

type State =
  | { kind: "loading" }
  | { kind: "logged-out"; canLogin: boolean }
  | { kind: "error"; message: string }
  | { kind: "ready"; tracks: Track[]; telegramLinked: boolean };

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong. Please try again.");

export function TripsList() {
  const [state, setState] = useState<State>({ kind: "loading" });

  async function load() {
    try {
      const me = await getMe();
      if (!me) return setState({ kind: "logged-out", canLogin: await googleEnabled() });
      setState({ kind: "ready", tracks: await listTracks(), telegramLinked: me.telegramLinked });
    } catch (err) {
      setState({ kind: "error", message: errorText(err) });
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (state.kind === "loading")
    return (
      <div className="space-y-4" role="status" aria-label="Loading your trips">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-44 rounded-2xl" />
        <div className="skeleton h-44 rounded-2xl" />
      </div>
    );

  if (state.kind === "logged-out")
    return (
      <Card className="rounded-2xl text-center shadow-card">
        <CardHeader className="items-center">
          <span className="mb-2 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <LockIcon className="size-6" aria-hidden />
          </span>
          <CardTitle className="text-lg">Log in to see your trips</CardTitle>
          <CardDescription>Your tracked tickets are saved to your account, so they follow you across devices.</CardDescription>
        </CardHeader>
        <CardContent>
          {state.canLogin ? (
            <GoogleLoginLink className="h-11 w-full" />
          ) : (
            <p className="text-sm text-muted-foreground">Login isn&apos;t available right now. Please try again later.</p>
          )}
        </CardContent>
      </Card>
    );

  if (state.kind === "error")
    return (
      <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <p>{state.message}</p>
        <Button variant="outline" size="sm" onClick={() => { setState({ kind: "loading" }); load(); }}>
          Try again
        </Button>
      </div>
    );

  const active = state.tracks.filter((t) => t.active);
  const ended = state.tracks.filter((t) => !t.active);

  if (state.tracks.length === 0)
    return (
      <div className="space-y-6">
        <TelegramCard initiallyLinked={state.telegramLinked} />
        <div className="space-y-3 rounded-2xl border border-dashed bg-card p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <TrainFrontIcon className="size-6" aria-hidden />
          </span>
          <p className="font-medium">No tracked tickets yet</p>
          <p className="text-sm text-muted-foreground">Check a waitlisted PNR and choose “Track this ticket”.</p>
          <Link href="/" className={buttonVariants({ className: "h-11 rounded-xl px-5" })}>
            Check a PNR
          </Link>
        </div>
        <DeleteAccount />
      </div>
    );

  const onStopped = (id: string) =>
    setState({
      kind: "ready",
      telegramLinked: state.telegramLinked,
      tracks: state.tracks.map((t) => (t.id === id ? { ...t, active: false, nextPollAt: null } : t)),
    });

  return (
    <div className="space-y-8">
      <Summary tracks={state.tracks} />
      <TelegramCard initiallyLinked={state.telegramLinked} />
      <section className="space-y-3" aria-labelledby="active-heading">
        <h2 id="active-heading" className="text-sm font-medium text-muted-foreground">
          Tracking now ({active.length})
        </h2>
        {active.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is being tracked right now.</p>
        ) : (
          active.map((t) => <TripCard key={t.id} track={t} onStopped={onStopped} />)
        )}
      </section>
      {ended.length > 0 && (
        <section className="space-y-3" aria-labelledby="ended-heading">
          <h2 id="ended-heading" className="text-sm font-medium text-muted-foreground">
            Finished ({ended.length})
          </h2>
          {ended.map((t) => <TripCard key={t.id} track={t} onStopped={onStopped} />)}
        </section>
      )}
      <DeleteAccount />
    </div>
  );
}

function Summary({ tracks }: { tracks: Track[] }) {
  const active = tracks.filter((t) => t.active).length;
  const confirmed = tracks.filter((t) => t.currentStatus?.toUpperCase().startsWith("CNF")).length;
  const stats = [
    { label: "Tracking now", value: active, icon: <BellRingIcon className="size-4" aria-hidden /> },
    { label: "Confirmed", value: confirmed, icon: TONE_ICON.good },
    { label: "All tickets", value: tracks.length, icon: <TrainFrontIcon className="size-4" aria-hidden /> },
  ];
  return (
    <div className="grid grid-cols-3 gap-3">
      {stats.map((x) => (
        <div key={x.label} className="rounded-2xl border bg-card p-3 shadow-card sm:p-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">{x.icon}<span>{x.label}</span></p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{x.value}</p>
        </div>
      ))}
    </div>
  );
}

function TripCard({ track: t, onStopped }: { track: Track; onStopped: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<Snapshot[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);

  const confirmed = t.currentStatus?.toUpperCase().startsWith("CNF") ?? false;
  const v = t.lastProbability == null ? null : verdict(t.lastProbability);

  async function toggleHistory() {
    const next = !open;
    setOpen(next);
    if (next && history == null) {
      setHistoryError(null);
      try {
        setHistory((await trackHistory(t.id)).snapshots);
      } catch (err) {
        setHistoryError(errorText(err));
      }
    }
  }

  async function onStop() {
    setStopping(true);
    setStopError(null);
    try {
      await stopTrack(t.id);
      onStopped(t.id);
    } catch (err) {
      setStopError(errorText(err));
    } finally {
      setStopping(false);
      setConfirmStop(false);
    }
  }

  return (
    <Card className={"rounded-2xl shadow-card " + (t.active ? "" : "opacity-90")}>
      <CardHeader>
        <CardTitle>
          {t.trainNumber} {t.trainName}
        </CardTitle>
        <CardDescription>
          {formatDate(t.travelDate)} · {t.fromStation} → {t.toStation} · {t.travelClass} · {t.quota} quota
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          {!confirmed && v && t.lastProbability != null ? (
            <ProbabilityRing probability={t.lastProbability} tone={v.tone} size={96} />
          ) : (
            <span className="grid size-24 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
              {confirmed ? <span className="scale-[2.2]">{TONE_ICON.good}</span> : <span className="text-2xl">–</span>}
            </span>
          )}
          <dl className="min-w-0 space-y-1 text-sm">
            <dt className="text-muted-foreground">Status now</dt>
            <dd className="text-xl font-semibold tabular-nums">{t.currentStatus ?? "Not checked yet"}</dd>
            {t.originalWlPosition != null && (
              <dd className="text-xs text-muted-foreground tabular-nums">
                Started at {t.wlType ?? "WL"} {t.originalWlPosition}
              </dd>
            )}
            {confirmed ? (
              <dd className="flex items-center gap-1.5 font-medium">{TONE_ICON.good} Confirmed</dd>
            ) : v ? (
              <dd className="flex items-center gap-1.5 text-xs font-medium">{TONE_ICON[v.tone]} {v.label}</dd>
            ) : null}
          </dl>
        </div>

        <p className="text-xs text-muted-foreground">
          {t.active
            ? t.lastPolledAt
              ? `Last checked ${fullTime(Date.parse(t.lastPolledAt))} IST`
              : "Waiting for the first check"
            : confirmed
              ? "Your ticket is confirmed, so tracking has ended."
              : t.chartPrepared
                ? "Chart prepared: this status is final."
                : "Tracking stopped."}
        </p>

        <FeedbackPrompt track={t} />

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={toggleHistory} aria-expanded={open}>
            <ChevronDownIcon className={open ? "rotate-180 transition-transform" : "transition-transform"} />
            {open ? "Hide history" : "Show history"}
          </Button>
          {t.active &&
            (confirmStop ? (
              <>
                <Button variant="destructive" size="sm" onClick={onStop} disabled={stopping}>
                  {stopping && <LoaderCircleIcon className="animate-spin" aria-hidden />} Yes, stop tracking
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmStop(false)} disabled={stopping}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmStop(true)}>
                Stop tracking
              </Button>
            ))}
        </div>
        {stopError && (
          <p role="alert" className="text-sm text-destructive">
            {stopError}
          </p>
        )}

        {open && (
          <div className="border-t pt-4">
            {historyError ? (
              <p role="alert" className="text-sm text-destructive">
                {historyError}
              </p>
            ) : history == null ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircleIcon className="size-4 animate-spin" aria-hidden /> Loading history…
              </p>
            ) : (
              <WlHistoryChart snapshots={history} />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

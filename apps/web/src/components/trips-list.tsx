"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon, LoaderCircleIcon, TrainFrontIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ApiError, getMe, googleEnabled, listTracks, stopTrack, trackHistory, type Snapshot, type Track,
} from "@/lib/api";
import { formatDate, verdict } from "@/lib/format";
import { fullTime } from "@/lib/history";
import { T, useT } from "@/lib/i18n";
import { GoogleLoginLink } from "./auth-bar";
import { DeleteAccount } from "./delete-account";
import { FeedbackPrompt } from "./feedback-prompt";
import { TelegramCard } from "./telegram-card";
import { ChanceGauge } from "./chance-gauge";
import { TONE_ICON } from "./result-card";
import { WlHistoryChart } from "./wl-history-chart";

type State =
  | { kind: "loading" }
  | { kind: "logged-out"; canLogin: boolean }
  | { kind: "error"; message: string }
  | { kind: "ready"; tracks: Track[]; telegramLinked: boolean };

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong. Please try again.");

export function TripsList() {
  const t = useT();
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
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon className="size-4 animate-spin" aria-hidden /> <T>Loading your trips…</T>
      </p>
    );

  if (state.kind === "logged-out")
    return (
      <Card>
        <CardHeader>
          <CardTitle><T>Log in to see your trips</T></CardTitle>
          <CardDescription><T>Your tracked tickets are saved to your account.</T></CardDescription>
        </CardHeader>
        <CardContent>
          {state.canLogin ? (
            <GoogleLoginLink className="h-10 w-full" />
          ) : (
            <p className="text-sm text-muted-foreground"><T>Login isn't available right now. Please try again later.</T></p>
          )}
        </CardContent>
      </Card>
    );

  if (state.kind === "error")
    return (
      <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <p>{state.message}</p>
        <Button variant="outline" size="sm" onClick={() => { setState({ kind: "loading" }); load(); }}>
          <T>Try again</T>
        </Button>
      </div>
    );

  const active = state.tracks.filter((t) => t.active);
  const ended = state.tracks.filter((t) => !t.active);

  if (state.tracks.length === 0)
    return (
      <div className="space-y-6">
        <TelegramCard initiallyLinked={state.telegramLinked} />
        <div className="space-y-3 rounded-lg border p-6 text-center">
          <TrainFrontIcon className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium"><T>No tracked tickets yet</T></p>
          <p className="text-sm text-muted-foreground"><T>Check a waitlisted PNR and choose “Track this ticket”.</T></p>
          <Link href="/" className={buttonVariants({ className: "h-10" })}>
            <T>Check a PNR</T>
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
      <TelegramCard initiallyLinked={state.telegramLinked} />
      <section className="space-y-3" aria-labelledby="active-heading">
        <h2 id="active-heading" className="text-sm font-medium text-muted-foreground">
          {t(`Tracking now (${active.length})`)}
        </h2>
        {active.length === 0 ? (
          <p className="text-sm text-muted-foreground"><T>Nothing is being tracked right now.</T></p>
        ) : (
          active.map((t) => <TripCard key={t.id} track={t} onStopped={onStopped} />)
        )}
      </section>
      {ended.length > 0 && (
        <section className="space-y-3" aria-labelledby="ended-heading">
          <h2 id="ended-heading" className="text-sm font-medium text-muted-foreground">
            {t(`Finished (${ended.length})`)}
          </h2>
          {ended.map((t) => <TripCard key={t.id} track={t} onStopped={onStopped} />)}
        </section>
      )}
      <DeleteAccount />
    </div>
  );
}

function TripCard({ track: t, onStopped }: { track: Track; onStopped: (id: string) => void }) {
  const tr = useT();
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
    <Card className={t.active ? undefined : "opacity-90"}>
      <CardHeader>
        <CardTitle>
          {t.trainNumber} {t.trainName}
        </CardTitle>
        <CardDescription>
          {formatDate(t.travelDate)} · {t.fromStation} → {t.toStation} · {t.travelClass} · {t.quota} quota
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">{tr("Status now")}</dt>
            <dd className="text-lg font-semibold tabular-nums">{t.currentStatus ?? tr("Not checked yet")}</dd>
            {t.originalWlPosition != null && (
              <dd className="text-xs text-muted-foreground tabular-nums">
                {tr(`Started at ${t.wlType ?? "WL"} ${t.originalWlPosition}`)}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-muted-foreground">{tr("Chance of confirming")}</dt>
            {confirmed ? (
              <dd className="flex items-center gap-1.5 text-lg font-semibold">{TONE_ICON.good} {tr("Confirmed")}</dd>
            ) : v && t.lastProbability != null ? (
              <>
                <dd>
                  <ChanceGauge probability={t.lastProbability} tone={v.tone} />
                </dd>
                <dd className="flex items-center justify-center gap-1 text-xs font-medium">
                  {TONE_ICON[v.tone]} {tr(v.label)}
                </dd>
              </>
            ) : (
              <dd className="text-lg font-semibold">–</dd>
            )}
          </div>
        </dl>

        <p className="text-xs text-muted-foreground">
          {t.active
            ? t.lastPolledAt
              ? tr(`Last checked ${fullTime(Date.parse(t.lastPolledAt))} IST`)
              : tr("Waiting for the first check")
            : confirmed
              ? tr("Your ticket is confirmed, so tracking has ended.")
              : t.chartPrepared
                ? tr("Chart prepared: this status is final.")
                : tr("Tracking stopped.")}
        </p>

        <FeedbackPrompt track={t} />

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={toggleHistory} aria-expanded={open}>
            <ChevronDownIcon className={open ? "rotate-180 transition-transform" : "transition-transform"} />
            {tr(open ? "Hide history" : "Show history")}
          </Button>
          {t.active &&
            (confirmStop ? (
              <>
                <Button variant="destructive" size="sm" onClick={onStop} disabled={stopping}>
                  {stopping && <LoaderCircleIcon className="animate-spin" aria-hidden />} {tr("Yes, stop tracking")}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmStop(false)} disabled={stopping}>
                  {tr("Cancel")}
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmStop(true)}>
                {tr("Stop tracking")}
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
                <LoaderCircleIcon className="size-4 animate-spin" aria-hidden /> {tr("Loading history…")}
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

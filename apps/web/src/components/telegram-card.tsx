"use client";

import { useEffect, useState } from "react";
import { BellRingIcon, CheckCircle2Icon, LoaderCircleIcon, SendIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { T, useT } from "@/lib/i18n";
import { ApiError, getMe, startTelegramLink, telegramEnabled, unlinkTelegram } from "@/lib/api";

type State =
  | { kind: "linked" }
  | { kind: "idle" }
  | { kind: "creating" }
  | { kind: "waiting"; url: string; expiresAt: number }
  | { kind: "expired" }
  | { kind: "error"; message: string };

const POLL_MS = 3000;
const errorText = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong. Please try again.");

/**
 * Lets a logged-in user connect Telegram so alerts for tickets tracked on the website reach their phone.
 * The user presses a link that opens the bot with a one-time code; this card then waits for the link to complete.
 */
export function TelegramCard({ initiallyLinked }: { initiallyLinked: boolean }) {
  const t = useT();
  const [state, setState] = useState<State>({ kind: initiallyLinked ? "linked" : "idle" });
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    telegramEnabled().then((ok) => !cancelled && setAvailable(ok));
    return () => {
      cancelled = true;
    };
  }, []);

  // While waiting, check every few seconds whether the user pressed Start in the bot.
  const waiting = state.kind === "waiting" ? state : null;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(async () => {
      if (Date.now() >= waiting.expiresAt) return setState({ kind: "expired" });
      const me = await getMe();
      if (me?.telegramLinked) setState({ kind: "linked" });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting]);

  async function connect() {
    setState({ kind: "creating" });
    try {
      const { url, expiresAt } = await startTelegramLink();
      setState({ kind: "waiting", url, expiresAt: new Date(expiresAt).getTime() });
    } catch (err) {
      setState({ kind: "error", message: errorText(err) });
    }
  }

  async function disconnect() {
    try {
      await unlinkTelegram();
      setState({ kind: "idle" });
    } catch (err) {
      setState({ kind: "error", message: errorText(err) });
    }
  }

  // Hidden until we know, and when the server can't link accounts (an already linked account still shows its status).
  if (state.kind !== "linked" && !available) return null;

  return (
    <section aria-label={t("Telegram alerts")} className="rounded-lg border p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-muted-foreground">
          {state.kind === "linked" ? <CheckCircle2Icon className="size-5" aria-hidden /> : <BellRingIcon className="size-5" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          {state.kind === "linked" ? (
            <>
              <div>
                <p className="font-medium"><T>Telegram alerts are on</T></p>
                <p className="text-sm text-muted-foreground">
                  <T>When a tracked ticket moves, we message you in Telegram. Send /alerts off in the bot to pause them.</T>
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={disconnect}>
                <T>Disconnect Telegram</T>
              </Button>
            </>
          ) : (
            <>
              <div>
                <p className="font-medium"><T>Get alerts on your phone</T></p>
                <p className="text-sm text-muted-foreground">
                  <T>Connect Telegram and we'll message you when a ticket you track here moves up, is confirmed or gets its chart.</T>
                </p>
              </div>

              {(state.kind === "idle" || state.kind === "expired" || state.kind === "error") && (
                <div className="space-y-2">
                  {state.kind === "expired" && <p className="text-sm text-muted-foreground"><T>That link expired. Create a new one.</T></p>}
                  {state.kind === "error" && (
                    <p role="alert" className="text-sm text-destructive">
                      {state.message}
                    </p>
                  )}
                  <Button className="h-10" onClick={connect}>
                    <SendIcon aria-hidden /> <T>Connect Telegram</T>
                  </Button>
                </div>
              )}

              {state.kind === "creating" && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden /> <T>Creating your link…</T>
                </p>
              )}

              {state.kind === "waiting" && (
                <div className="space-y-2">
                  <a href={state.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: "h-10" })}>
                    <SendIcon aria-hidden /> <T>Open Telegram</T>
                  </a>
                  <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                    <LoaderCircleIcon className="size-4 animate-spin" aria-hidden /> <T>Press Start in the bot. This page updates by itself.</T>
                  </p>
                  <p className="text-xs text-muted-foreground"><T>The link works once and expires in 10 minutes.</T></p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import { LoaderCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { T, useT } from "@/lib/i18n";
import { ApiError, sendFeedback, type Outcome, type OutcomeResult, type Track } from "@/lib/api";

const OPTIONS: { result: OutcomeResult; label: string }[] = [
  { result: "CONFIRMED", label: "✅ Confirmed" },
  { result: "RAC", label: "🟡 Got RAC" },
  { result: "WAITLISTED", label: "⏳ Stayed waitlisted" },
  { result: "CANCELLED", label: "❌ Cancelled" },
];
const LABEL = Object.fromEntries(OPTIONS.map((o) => [o.result, o.label])) as Record<OutcomeResult, string>;

/** Same rule as the server: you can answer once the travel date is before today (UTC date). */
const travelPassed = (travelDate: string) => travelDate.slice(0, 10) < new Date().toISOString().slice(0, 10);

/**
 * "Did your ticket confirm?" for tickets whose journey has passed. Optional, and the answer becomes the
 * ticket's final result, which we use to check and improve the predictions.
 */
export function FeedbackPrompt({ track: t }: { track: Track }) {
  const tr = useT();
  const [outcome, setOutcome] = useState<Outcome | null>(t.outcome);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState<OutcomeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!travelPassed(t.travelDate)) return null;

  async function answer(result: OutcomeResult) {
    setSaving(result);
    setError(null);
    try {
      setOutcome(await sendFeedback(t.id, result));
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(null);
    }
  }

  if (outcome?.source === "USER" && !editing)
    return (
      <p className="text-sm">
        <T>You told us:</T> <strong>{tr(LABEL[outcome.result])}</strong>. <T>Thanks, it helps improve the predictions.</T>{" "}
        <button type="button" onClick={() => setEditing(true)} className="underline underline-offset-2">
          <T>Change</T>
        </button>
      </p>
    );

  return (
    <div role="group" aria-label={tr("How did your ticket turn out?")} className="space-y-2 rounded-lg border p-3">
      <div>
        <p className="text-sm font-medium"><T>Did your ticket confirm?</T></p>
        <p className="text-xs text-muted-foreground"><T>Optional. Your answer helps us check and improve our predictions.</T></p>
      </div>
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <Button key={o.result} variant="outline" size="sm" disabled={saving !== null} onClick={() => answer(o.result)}>
            {saving === o.result && <LoaderCircleIcon className="animate-spin" aria-hidden />} {tr(o.label)}
          </Button>
        ))}
        {editing && (
          <Button variant="ghost" size="sm" disabled={saving !== null} onClick={() => setEditing(false)}>
            <T>Cancel</T>
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

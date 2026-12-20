"use client";

import { useState } from "react";
import Link from "next/link";
import { LoaderCircleIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { T, useT } from "@/lib/i18n";
import { ApiError, deleteAccount } from "@/lib/api";

/** "Delete my account": asks once more, then erases everything and returns to the home page. */
export function DeleteAccount() {
  const t = useT();
  const [step, setStep] = useState<"idle" | "confirm" | "deleting">("idle");
  const [error, setError] = useState<string | null>(null);

  async function erase() {
    setStep("deleting");
    setError(null);
    try {
      await deleteAccount();
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setStep("confirm");
    }
  }

  return (
    <section aria-labelledby="your-data-heading" className="space-y-3 border-t pt-6">
      <h2 id="your-data-heading" className="text-sm font-medium text-muted-foreground">
        <T>Your data</T>
      </h2>
      <p className="text-sm text-muted-foreground">
        <T>You can erase your account and everything tied to it at any time. See the</T>{" "}
        <Link href="/privacy" className="underline underline-offset-2">
          <T>privacy page</T>
        </Link>{" "}
        <T>for what we keep.</T>
      </p>

      {step === "idle" ? (
        <Button variant="outline" size="sm" onClick={() => setStep("confirm")}>
          <Trash2Icon aria-hidden /> <T>Delete my account</T>
        </Button>
      ) : (
        <div role="alertdialog" aria-label={t("Confirm account deletion")} className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p>
            <T>This permanently deletes your account, tracked tickets, history and alerts, and disconnects Telegram. It can't be undone.</T>
          </p>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="destructive" size="sm" disabled={step === "deleting"} onClick={erase}>
              {step === "deleting" ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : null} <T>Yes, delete everything</T>
            </Button>
            <Button variant="ghost" size="sm" disabled={step === "deleting"} onClick={() => setStep("idle")}>
              <T>Cancel</T>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

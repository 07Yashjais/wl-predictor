"use client";

import { useState } from "react";
import Link from "next/link";
import { LoaderCircleIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError, deleteAccount } from "@/lib/api";

/** "Delete my account": asks once more, then erases everything and returns to the home page. */
export function DeleteAccount() {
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
        Your data
      </h2>
      <p className="text-sm text-muted-foreground">
        You can erase your account and everything tied to it at any time. See the{" "}
        <Link href="/privacy" className="underline underline-offset-2">
          privacy page
        </Link>{" "}
        for what we keep.
      </p>

      {step === "idle" ? (
        <Button variant="outline" size="sm" onClick={() => setStep("confirm")}>
          <Trash2Icon aria-hidden /> Delete my account
        </Button>
      ) : (
        <div role="alertdialog" aria-label="Confirm account deletion" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p>
            This permanently deletes your account, tracked tickets, history and alerts, and disconnects Telegram. It can&apos;t be undone.
          </p>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="destructive" size="sm" disabled={step === "deleting"} onClick={erase}>
              {step === "deleting" ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : null} Yes, delete everything
            </Button>
            <Button variant="ghost" size="sm" disabled={step === "deleting"} onClick={() => setStep("idle")}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

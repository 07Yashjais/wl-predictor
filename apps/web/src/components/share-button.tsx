"use client";

import { useState } from "react";
import { CheckIcon, Share2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { T } from "@/lib/i18n";

/** Shares a plain-text summary. Never includes the PNR or any passenger detail. */
export function ShareButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function onShare() {
    const url = typeof window === "undefined" ? "" : window.location.origin;
    const message = `${text}\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "WL Predictor", text, url });
        return;
      }
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // User dismissed the share sheet, or clipboard is blocked: nothing to do.
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={onShare} className="rounded-xl">
      {copied ? <CheckIcon aria-hidden /> : <Share2Icon aria-hidden />}
      <span aria-live="polite">{copied ? <T>Copied</T> : <T>Share</T>}</span>
    </Button>
  );
}

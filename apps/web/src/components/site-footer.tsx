import Link from "next/link";
import { TELEGRAM_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-12 space-y-1 border-t pt-4 text-xs text-muted-foreground">
      <p>
        Prefer Telegram?{" "}
        <a href={TELEGRAM_URL} className="underline underline-offset-2" target="_blank" rel="noopener noreferrer">
          Chat with the WL Predictor bot
        </a>{" "}
        to check a PNR and get alerts.
      </p>
      <p>
        Estimates only, not affiliated with IRCTC or Indian Railways. Passenger names are never stored.{" "}
        <Link href="/privacy" className="underline underline-offset-2">
          Privacy &amp; disclaimer
        </Link>
      </p>
    </footer>
  );
}

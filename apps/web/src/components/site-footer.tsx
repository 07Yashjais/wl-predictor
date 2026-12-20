import Link from "next/link";
import { SendIcon } from "lucide-react";
import { Logo } from "./logo";
import { TELEGRAM_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-muted/40">
      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">
            Honest odds for your waitlisted train ticket, and an alert when they change.
          </p>
        </div>
        <nav aria-label="Product" className="space-y-2 text-sm">
          <p className="font-medium">Product</p>
          <ul className="space-y-1.5 text-muted-foreground">
            <li>
              <Link href="/" className="hover:text-foreground">
                Check a PNR
              </Link>
            </li>
            <li>
              <Link href="/trips" className="hover:text-foreground">
                My trips
              </Link>
            </li>
            <li>
              <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground">
                <SendIcon className="size-3.5" aria-hidden /> Telegram bot
              </a>
            </li>
          </ul>
        </nav>
        <nav aria-label="Legal" className="space-y-2 text-sm">
          <p className="font-medium">Trust</p>
          <ul className="space-y-1.5 text-muted-foreground">
            <li>
              <Link href="/privacy" className="hover:text-foreground">
                Privacy &amp; data deletion
              </Link>
            </li>
            <li>
              <Link href="/privacy#disclaimer" className="hover:text-foreground">
                Disclaimer
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto w-full max-w-5xl px-4 py-4 text-xs text-muted-foreground">
          Estimates only, not a guarantee. WL Predictor is not affiliated with IRCTC or Indian Railways. Passenger names are never stored.
        </p>
      </div>
    </footer>
  );
}

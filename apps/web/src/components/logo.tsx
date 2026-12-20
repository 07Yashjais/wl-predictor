import Link from "next/link";
import { TrainFrontIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The brand mark: a train on a blue tile with a saffron signal dot. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary),black_25%)] text-primary-foreground shadow-sm",
        className,
      )}
    >
      <TrainFrontIcon className="size-5" />
      <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-saffron ring-2 ring-background" />
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2.5 rounded-lg", className)} aria-label="WL Predictor home">
      <LogoMark />
      <span className="text-[1.05rem] font-semibold leading-none tracking-tight">
        WL <span className="text-primary">Predictor</span>
      </span>
    </Link>
  );
}

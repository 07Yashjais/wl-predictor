import { CheckCircle2Icon, ClockIcon, HourglassIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Kind = "CNF" | "RAC" | "WL" | "OTHER";

const STYLE: Record<Kind, { classes: string; icon: React.ReactNode; word: string }> = {
  CNF: { classes: "bg-status-good/12 text-[color-mix(in_oklch,var(--status-good),black_35%)] dark:text-status-good", icon: <CheckCircle2Icon className="size-3.5" aria-hidden />, word: "Confirmed" },
  RAC: { classes: "bg-status-warning/18 text-[color-mix(in_oklch,var(--status-warning),black_55%)] dark:text-status-warning", icon: <HourglassIcon className="size-3.5" aria-hidden />, word: "RAC" },
  WL: { classes: "bg-primary/10 text-primary", icon: <ClockIcon className="size-3.5" aria-hidden />, word: "Waitlisted" },
  OTHER: { classes: "bg-muted text-muted-foreground", icon: null, word: "" },
};

/** A passenger's status, e.g. "GNWL/12", with a word and icon so colour is never the only signal. */
export function StatusPill({ kind, status, className }: { kind: Kind; status: string; className?: string }) {
  const s = STYLE[kind] ?? STYLE.OTHER;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums", s.classes, className)}>
      {s.icon}
      {status}
      {s.word && kind !== "CNF" && <span className="sr-only"> ({s.word})</span>}
    </span>
  );
}

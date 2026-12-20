import { pct, type Verdict } from "@/lib/format";

const TONE_STROKE: Record<Verdict["tone"], string> = {
  good: "var(--status-good)",
  warning: "var(--status-warning)",
  critical: "var(--status-critical)",
};

const CX = 100;
const CY = 100;
const R = 78;

/** Point on the half-circle at fraction f (0 = far left, 1 = far right). */
function at(f: number) {
  const a = Math.PI * (1 - f);
  return { x: CX + R * Math.cos(a), y: CY - R * Math.sin(a) };
}
function arc(from: number, to: number) {
  const a = at(from);
  const b = at(to);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${R} ${R} 0 0 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

/**
 * A half-circle gauge: a faint red / amber / green track (the same 40% and 70% cut-offs as the verdict),
 * a bold arc filled up to the chance, and a marker on the track. The number and the verdict word
 * carry the meaning, so colour is never the only cue.
 */
export function ChanceGauge({ probability, tone }: { probability: number; tone: Verdict["tone"] }) {
  const p = Math.max(0, Math.min(1, probability));
  const dot = at(p);
  const stroke = TONE_STROKE[tone];

  return (
    <div className="relative mx-auto w-full max-w-[220px]">
      <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={`${pct(p)} chance of confirmation`}>
        {/* zone track */}
        <path d={arc(0, 0.4)} fill="none" stroke="var(--status-critical)" strokeOpacity={0.22} strokeWidth={14} strokeLinecap="butt" />
        <path d={arc(0.4, 0.7)} fill="none" stroke="var(--status-warning)" strokeOpacity={0.25} strokeWidth={14} strokeLinecap="butt" />
        <path d={arc(0.7, 1)} fill="none" stroke="var(--status-good)" strokeOpacity={0.22} strokeWidth={14} strokeLinecap="butt" />
        {/* value */}
        <path
          d={arc(0, 1)}
          pathLength={100}
          fill="none"
          stroke={stroke}
          strokeWidth={14}
          strokeLinecap="round"
          strokeDasharray={`${p * 100} 100`}
          style={{ ["--ring-circumference" as string]: p * 100, animation: "ring-fill 0.9s cubic-bezier(0.22, 1, 0.36, 1) both" }}
        />
        {/* marker */}
        <circle cx={dot.x} cy={dot.y} r={9} fill="var(--card)" stroke={stroke} strokeWidth={4} />
        {/* scale */}
        <text x={at(0).x} y={CY + 13} textAnchor="middle" className="fill-muted-foreground text-[9px]">0%</text>
        <text x={at(1).x} y={CY + 13} textAnchor="middle" className="fill-muted-foreground text-[9px]">100%</text>
      </svg>
      <div className="absolute inset-x-0 bottom-3 flex flex-col items-center">
        <span className="text-3xl font-semibold leading-none tracking-tight tabular-nums">{pct(p)}</span>
      </div>
    </div>
  );
}

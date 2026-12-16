"use client";

import { useEffect, useRef, useState } from "react";
import type { Snapshot } from "@/lib/api";
import { pct } from "@/lib/format";
import { axisTime, fullTime, niceTicks, toPoints, type HistoryPoint } from "@/lib/history";

const HEIGHT = 180;
const PAD = { top: 12, right: 16, bottom: 26, left: 40 };

/** Waitlist position over time, as a step line (the position holds until the next check). */
export function WlHistoryChart({ snapshots }: { snapshots: Snapshot[] }) {
  const points = toPoints(snapshots);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length === 0) {
    return <p className="text-sm text-muted-foreground">No waitlist checks recorded yet. The first one appears within a few hours.</p>;
  }

  return (
    <div className="space-y-2">
      <div ref={wrapRef} className="relative w-full" style={{ height: HEIGHT }}>
        {width > 0 && <Plot points={points} width={width} active={active} setActive={setActive} />}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">Checked (IST)</th>
              <th className="py-1 font-medium">Status</th>
              <th className="py-1 text-right font-medium">Chance</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {points.map((p) => (
              <tr key={p.t} className="border-t">
                <td className="py-1">{fullTime(p.t)}</td>
                <td className="py-1">{p.label}</td>
                <td className="py-1 text-right">{p.probability == null ? "–" : pct(p.probability)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Plot({
  points, width, active, setActive,
}: {
  points: HistoryPoint[];
  width: number;
  active: number | null;
  setActive: (i: number | null) => void;
}) {
  const innerW = Math.max(1, width - PAD.left - PAD.right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = t1 - t0;
  const ticks = niceTicks(Math.max(...points.map((p) => p.y)));
  const yMax = ticks[ticks.length - 1] || 1;

  // A single check sits in the middle; otherwise time runs left to right.
  const x = (t: number) => PAD.left + (span === 0 ? innerW / 2 : ((t - t0) / span) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / yMax) * innerH;

  // Step-after: hold each position flat until the next check, then drop (or rise) to the new one.
  let d = `M${x(points[0].t)},${y(points[0].y)}`;
  for (let i = 1; i < points.length; i++) d += `H${x(points[i].t)}V${y(points[i].y)}`;

  const timeTicks = span === 0 ? [t0] : [0, 1 / 3, 2 / 3, 1].map((f) => t0 + f * span);
  const last = points[points.length - 1];
  const showMarkers = points.length <= 40;

  function nearest(clientX: number, rect: DOMRect) {
    const px = clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(x(points[i].t) - px) < Math.abs(x(points[best].t) - px)) best = i;
    return best;
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const cur = active ?? points.length - 1;
    setActive(Math.min(points.length - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1))));
  }

  const a = active == null ? null : points[active];

  return (
    <>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`Waitlist position over time: started at ${points[0].label}, now ${last.label}. Use the left and right arrow keys to step through checks.`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        onPointerMove={(e) => setActive(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setActive(null)}
        className="touch-none overflow-visible rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {/* Recessive grid and y labels */}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
              {v === 0 ? "Off WL" : `WL ${v}`}
            </text>
          </g>
        ))}
        {timeTicks.map((t, i) => (
          <text
            key={i}
            x={x(t)}
            y={HEIGHT - 6}
            textAnchor={span === 0 ? "middle" : i === 0 ? "start" : i === timeTicks.length - 1 ? "end" : "middle"}
            className="fill-muted-foreground text-[11px]"
          >
            {axisTime(t, span)}
          </text>
        ))}

        <path d={d} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {showMarkers &&
          points.map((p, i) => (
            <circle key={i} cx={x(p.t)} cy={y(p.y)} r={4} fill="var(--series-1)" stroke="var(--card)" strokeWidth={2} />
          ))}
        {!showMarkers && <circle cx={x(last.t)} cy={y(last.y)} r={4} fill="var(--series-1)" stroke="var(--card)" strokeWidth={2} />}

        {/* Direct label on the latest check only */}
        {a == null && (
          <text
            x={x(last.t)}
            y={y(last.y) - 10}
            textAnchor={span === 0 ? "middle" : "end"}
            className="fill-foreground text-[12px] font-medium tabular-nums"
          >
            {last.label}
          </text>
        )}

        {a && (
          <g pointerEvents="none">
            <line x1={x(a.t)} x2={x(a.t)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-muted-foreground" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={x(a.t)} cy={y(a.y)} r={6} fill="var(--series-1)" stroke="var(--card)" strokeWidth={2} />
          </g>
        )}
      </svg>

      {a && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 w-max rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-sm"
          style={{
            left: Math.min(Math.max(x(a.t) - 70, 0), width - 140),
          }}
        >
          <div className="font-medium tabular-nums">{a.label}</div>
          <div className="text-muted-foreground">{fullTime(a.t)}</div>
          {a.probability != null && <div className="tabular-nums">Chance: {pct(a.probability)}</div>}
        </div>
      )}
    </>
  );
}

import { T } from "@/lib/i18n";
import { PredictionResult } from "./result-card";
import { StatusPill } from "./status-pill";
import { TicketCard } from "./ticket-card";

/** Made-up numbers, shown on the landing page so people can see what a result looks like. Always labelled as an example. */
const SAMPLE = {
  probability: 0.58,
  range: [0.41, 0.74] as [number, number],
  reasons: [
    { label: "Waitlist position 12", impact: -18 },
    { label: "A week or more before travel", impact: 14 },
    { label: "Busy route", impact: -9 },
    { label: "Class usually sees many cancellations", impact: 11 },
  ],
  modelVersion: "example",
};

export function SampleTicket() {
  return (
    <div className="relative" aria-label="Example result">
      <span className="absolute -top-3 left-5 z-10 rounded-full bg-saffron px-3 py-1 text-xs font-bold uppercase tracking-wide text-saffron-foreground shadow-sm">
        <T>Example</T>
      </span>
      <TicketCard
        journey={{ trainNumber: "12345", trainName: "Sample Express", travelDate: "2027-01-15", from: "NDLS", to: "HWH", travelClass: "3A", quota: "GN", chartPrepared: false }}
      >
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground"><T>Passengers</T></h3>
          <ul className="divide-y rounded-xl border text-sm">
            <li className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <span className="text-muted-foreground"><T>Passenger 1</T></span>
              <StatusPill kind="WL" status="GNWL/12" />
            </li>
          </ul>
        </section>
        <PredictionResult prediction={SAMPLE} title="Passenger 1 · GNWL/12" />
      </TicketCard>
    </div>
  );
}

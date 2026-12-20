import type { Metadata } from "next";
import { TripsList } from "@/components/trips-list";

export const metadata: Metadata = {
  title: "My trips – WL Predictor",
  robots: { index: false },
};

export default function TripsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <header className="my-6 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">My trips</h1>
        <p className="text-muted-foreground">
          Tickets you are tracking. We check them regularly, more often as the journey gets closer, and alert you when the
          waitlist moves.
        </p>
      </header>
      <TripsList />
    </main>
  );
}

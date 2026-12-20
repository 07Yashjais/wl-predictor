import type { Metadata } from "next";
import { T } from "@/lib/i18n";
import { TripsList } from "@/components/trips-list";

export const metadata: Metadata = {
  title: "My trips – WL Predictor",
  robots: { index: false },
};

export default function TripsPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-10">
      <header className="my-6 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight"><T>My trips</T></h1>
        <p className="text-muted-foreground">
          <T>Tickets you are tracking. We check them regularly, more often as the journey gets closer, and alert you when the waitlist moves.</T>
        </p>
      </header>
      <TripsList />
    </main>
  );
}

import { AuthBar } from "@/components/auth-bar";
import { ManualPredict } from "@/components/manual-predict";
import { PnrCheck } from "@/components/pnr-check";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TELEGRAM_URL } from "@/lib/site";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-10">
      <AuthBar />

      <header className="my-6 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Will your waitlisted ticket confirm?</h1>
        <p className="text-muted-foreground">
          Enter your PNR or your waitlist details to see the chance of confirmation, and why.
        </p>
      </header>

      <Tabs defaultValue="pnr">
        <TabsList className="mb-4 w-full">
          <TabsTrigger value="pnr">I have a PNR</TabsTrigger>
          <TabsTrigger value="manual">Enter details</TabsTrigger>
        </TabsList>
        <TabsContent value="pnr">
          <PnrCheck />
        </TabsContent>
        <TabsContent value="manual">
          <ManualPredict />
        </TabsContent>
      </Tabs>

      <footer className="mt-12 space-y-1 border-t pt-4 text-xs text-muted-foreground">
        <p>
          Prefer Telegram?{" "}
          <a href={TELEGRAM_URL} className="underline underline-offset-2" target="_blank" rel="noopener noreferrer">
            Chat with the WL Predictor bot
          </a>{" "}
          to check a PNR and get alerts.
        </p>
        <p>Estimates only, not affiliated with IRCTC or Indian Railways. Passenger names are never stored.</p>
      </footer>
    </main>
  );
}

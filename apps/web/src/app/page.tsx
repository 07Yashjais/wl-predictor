import { AuthBar } from "@/components/auth-bar";
import { ManualPredict } from "@/components/manual-predict";
import { PnrCheck } from "@/components/pnr-check";
import { SiteFooter } from "@/components/site-footer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

      <SiteFooter />
    </main>
  );
}

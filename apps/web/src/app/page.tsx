import { BellRingIcon, LockKeyholeIcon, ScaleIcon, SearchIcon, SendIcon, ShieldCheckIcon, SparklesIcon, UserRoundXIcon } from "lucide-react";
import { ManualPredict } from "@/components/manual-predict";
import { PnrCheck } from "@/components/pnr-check";
import { SampleTicket } from "@/components/sample-ticket";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buttonVariants } from "@/components/ui/button";
import { TELEGRAM_URL } from "@/lib/site";
import { T } from "@/lib/i18n";

const STEPS = [
  { icon: SearchIcon, title: "Enter your PNR", text: "Type the 10-digit number from your ticket. No account needed to check." },
  { icon: SparklesIcon, title: "See your real chance", text: "A clear percentage, the likely range, and the reasons behind it." },
  { icon: BellRingIcon, title: "Get told when it moves", text: "Track the ticket and we alert you the moment the waitlist or the odds change." },
];

const TRUST = [
  { icon: UserRoundXIcon, title: "No passenger names", text: "We never store names. Only the train, date, class and waitlist position." },
  { icon: LockKeyholeIcon, title: "Your PNR stays private", text: "Stored only as a hash, plus an encrypted copy while tracking that is erased when it ends." },
  { icon: ScaleIcon, title: "Honest, not hyped", text: "You get a range and the reasons, not a false promise. Predictions are estimates." },
  { icon: ShieldCheckIcon, title: "Delete anytime", text: "Remove your account and every ticket with one click, or one Telegram command." },
];

export default function Home() {
  return (
    <main>
      {/* Hero: the checker comes first, because it is what people came to do. */}
      <section className="hero-glow relative overflow-hidden">
        <div className="dots pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden />
        <div className="relative mx-auto w-full max-w-2xl px-4 pb-12 pt-10 sm:pt-16">
          <div className="mb-6 text-center">
            <p className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur">
              <span className="size-1.5 rounded-full bg-saffron" aria-hidden /> <T>Free · no names stored · alerts on Telegram</T>
            </p>
            <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
              <T>Will your waitlisted ticket</T>{" "}
              <span className="relative whitespace-nowrap text-primary">
                <T>confirm?</T>
                <svg className="absolute -bottom-1.5 left-0 h-2 w-full text-saffron" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden>
                  <path d="M0 5 Q 25 0 50 4 T 100 3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-balance text-base text-muted-foreground sm:text-lg">
              <T>Enter your PNR and see the real chance your Indian Railways waitlist gets confirmed, why, and what to do about it.</T>
            </p>
          </div>

          <div className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-foreground/10 sm:p-6">
            <Tabs defaultValue="pnr">
              <TabsList className="mb-5 h-10 w-full">
                <TabsTrigger value="pnr"><T>I have a PNR</T></TabsTrigger>
                <TabsTrigger value="manual"><T>Enter details</T></TabsTrigger>
              </TabsList>
              <TabsContent value="pnr">
                <PnrCheck />
              </TabsContent>
              <TabsContent value="manual">
                <ManualPredict />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto w-full max-w-5xl scroll-mt-20 px-4 py-14">
        <div className="mb-8 max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary"><T>How it works</T></p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl"><T>Three steps, no refreshing</T></h2>
        </div>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border bg-card p-5 shadow-xs transition-shadow hover:shadow-card">
              <span className="mb-4 inline-flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <s.icon className="size-5" aria-hidden />
              </span>
              <span className="absolute right-5 top-5 text-3xl font-semibold text-muted-foreground/25 tabular-nums" aria-hidden>
                {i + 1}
              </span>
              <h3 className="font-semibold"><T>{s.title}</T></h3>
              <p className="mt-1 text-sm text-muted-foreground"><T>{s.text}</T></p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-muted/40 py-14">
        <div className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 lg:grid-cols-2">
          <div className="space-y-4">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary"><T>What you get</T></p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl"><T>An answer you can plan around</T></h2>
            <p className="text-muted-foreground">
              <T>Not just “WL 12”. You see how likely it is to clear, the range we are confident in, and exactly which factors push it up or down, so you know whether to keep the ticket or book a backup.</T>
            </p>
            <ul className="space-y-2 text-sm">
              {["A percentage and a plain-language verdict", "The likely range, so you see the uncertainty", "The reasons, as bars you can read at a glance", "Alerts when the waitlist moves"].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> <T>{t}</T>
                </li>
              ))}
            </ul>
          </div>
          <SampleTicket />
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-14">
        <div className="mb-8 max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary"><T>Built to be trusted</T></p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl"><T>Your ticket, your data</T></h2>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {TRUST.map((t) => (
            <li key={t.title} className="flex gap-4 rounded-2xl border bg-card p-5">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-saffron/20 text-[color-mix(in_oklch,var(--saffron),black_45%)] dark:text-saffron">
                <t.icon className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="font-semibold"><T>{t.title}</T></h3>
                <p className="mt-1 text-sm text-muted-foreground"><T>{t.text}</T></p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[oklch(0.44_0.17_262)] to-[oklch(0.3_0.12_265)] p-8 text-white sm:p-10">
          <div className="dots absolute inset-0 opacity-30 [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden />
          <div className="relative max-w-xl space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl"><T>Prefer to do it all in Telegram?</T></h2>
            <p className="text-white/80"><T>Send your PNR to the bot to check the odds, and tap once to track the ticket. We message you when it changes.</T></p>
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ className: "h-11 rounded-xl bg-saffron px-5 text-base font-semibold text-saffron-foreground hover:bg-saffron/90" })}
            >
              <SendIcon aria-hidden /> <T>Open the Telegram bot</T>
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { AuthBar } from "@/components/auth-bar";
import { SiteFooter } from "@/components/site-footer";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy & disclaimer – WL Predictor",
  description: "What WL Predictor stores, why, who sees it, and how to delete it. Also what our predictions can and can't promise.",
};

const UPDATED = "18 December 2026";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="space-y-3 scroll-mt-6">
      <h2 id={`${id}-h`} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

const List = ({ children }: { children: React.ReactNode }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-10">
      <AuthBar />
      <article className="my-6 space-y-8 text-sm leading-6 text-foreground/90">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Privacy &amp; disclaimer</h1>
          <p className="text-muted-foreground">Last updated {UPDATED}</p>
          <p>
            WL Predictor estimates whether a waitlisted Indian Railways ticket will get confirmed. We collect as little as we
            can to do that. This page says exactly what we keep, why, and how to delete it.
          </p>
        </header>

        <Section id="summary" title="The short version">
          <List>
            <li>We never store passenger names.</li>
            <li>We never store your PNR in readable form. Only a one-way hash, plus an encrypted copy while we track a ticket for you, which is erased when tracking ends.</li>
            <li>You can check a PNR or use the manual form without an account.</li>
            <li>No advertising, no analytics trackers, no selling or sharing data for marketing.</li>
            <li>You can delete your account and all your data yourself, any time.</li>
          </List>
        </Section>

        <Section id="collect" title="What we store, and why">
          <List>
            <li>
              <strong>Your account.</strong> If you log in with Google: your email address, name and Google’s account ID, so we
              can recognise you. If you use Telegram: your numeric Telegram ID (not your phone number or username).
            </li>
            <li>
              <strong>Tickets you track.</strong> Train, date, route, class, quota, your waitlist status and how it changes over
              time, and the chance we calculated each time. This powers your <Link href="/trips" className="underline underline-offset-2">My trips</Link> page and alerts.
            </li>
            <li>
              <strong>Your PNR, while tracking.</strong> We need it to re-check your ticket, so an encrypted copy is kept. It is
              erased as soon as tracking ends (ticket confirmed, chart prepared, journey over, or you stop tracking). A salted
              hash stays, only so we can tell that two requests are about the same ticket.
            </li>
            <li>
              <strong>Alerts we sent you,</strong> so we don’t repeat ourselves.
            </li>
            <li>
              <strong>How tickets turned out.</strong> If a ticket you tracked ends confirmed, RAC or waitlisted, or you tell us,
              we keep that result. Together with the inputs of each prediction (train, date, class, quota, waitlist position,
              number of passengers) it lets us check and improve our predictions. These prediction records contain no name, email,
              Telegram ID or PNR, and they are kept even after you delete your account because they can no longer be tied to you.
            </li>
            <li>
              <strong>A login cookie.</strong> One cookie keeps you logged in for 30 days. We store only a hash of it. We don’t use
              any other cookies, and no advertising or analytics cookies.
            </li>
          </List>
        </Section>

        <Section id="share" title="Who else sees data">
          <List>
            <li>
              <strong>A PNR status provider.</strong> To look up a PNR we send it to a third-party service that returns the ticket’s
              status. They receive the PNR, so only enter PNRs you are comfortable looking up. We keep a lookup result for 10
              minutes (under the hash, no names) so repeated checks don’t re-query.
            </li>
            <li>
              <strong>Google,</strong> only when you choose “Continue with Google”, to confirm who you are.
            </li>
            <li>
              <strong>Telegram,</strong> if you use the bot or connect it. Messages travel through Telegram and are subject to its
              own privacy policy.
            </li>
            <li>We don’t sell your data, and we don’t give it to advertisers.</li>
          </List>
        </Section>

        <Section id="choices" title="Your choices">
          <List>
            <li>
              <strong>See your data:</strong> the <Link href="/trips" className="underline underline-offset-2">My trips</Link> page shows every ticket we hold for you.
            </li>
            <li>
              <strong>Stop tracking a ticket:</strong> its encrypted PNR is erased immediately.
            </li>
            <li>
              <strong>Disconnect Telegram</strong> from My trips, or send <code className="rounded bg-muted px-1">/alerts off</code> in the bot to pause alerts.
            </li>
            <li>
              <strong>Delete everything:</strong> use “Delete my account” at the bottom of My trips, or send{" "}
              <code className="rounded bg-muted px-1">/deletedata</code> in the Telegram bot. This permanently removes your
              account, tracked tickets, history, alerts and login sessions. It can’t be undone.
            </li>
            <li>
              <strong>Telling us how a ticket turned out</strong> is always optional.
            </li>
          </List>
          <p>
            We keep your data until you delete it, except the encrypted PNR (see above) and login sessions (30 days).
          </p>
        </Section>

        <Section id="children" title="Who it’s for">
          <p>The service is meant for adults booking their own or their family’s travel. It isn’t aimed at children.</p>
        </Section>

        <Section id="disclaimer" title="Disclaimer">
          <List>
            <li>
              <strong>Predictions are estimates, not promises.</strong> Whether a ticket confirms depends on cancellations and
              railway decisions we can’t see. A high chance can still miss, and a low one can still confirm. Don’t rely on it for
              decisions that you can’t afford to get wrong, such as skipping a backup plan.
            </li>
            <li>
              <strong>We are not IRCTC or Indian Railways,</strong> and we aren’t affiliated with or endorsed by them. We can’t book,
              cancel or change tickets. Always check your official ticket status.
            </li>
            <li>
              <strong>Ticket data comes from a third party</strong> and can be late or wrong. The service is provided as is, and may
              be unavailable at times.
            </li>
          </List>
        </Section>

        <Section id="contact" title="Questions and changes">
          <p>
            {CONTACT_EMAIL ? (
              <>
                For privacy questions or requests, email{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2">
                  {CONTACT_EMAIL}
                </a>
                .
              </>
            ) : (
              <>You can delete your data yourself at any time, as described above.</>
            )}{" "}
            If we change this page in a way that matters, we’ll update the date at the top.
          </p>
        </Section>
      </article>
      <SiteFooter />
    </main>
  );
}

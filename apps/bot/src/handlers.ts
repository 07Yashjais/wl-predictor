import type { OutcomeResult, PrismaClient } from "@wl/db";
import { deleteAccount, FEEDBACK_LABELS, HttpError, PnrNotFoundError, PredictionLogger, predictionInput, ProviderError, redeemTelegramLinkToken, type PnrLookup, type TrackingService } from "@wl/core";
import { predict } from "@wl/predictor";
import { formatDate, formatPnrReply, formatTrackList, journeyLine, pct, trainLabel } from "./format.js";

export const PNR_RE = /(?<!\d)(\d{10})(?!\d)/;

export interface Reply {
  text: string;
  /** Set when the reply should offer a "Track this ticket" button for this PNR. */
  trackPnr?: string;
}

export interface HandlerDeps {
  prisma: PrismaClient;
  lookup: PnrLookup;
  tracking: TrackingService;
  logError?: (msg: string, err: unknown) => void;
}

/**
 * Everything the bot does, as plain functions from (telegram user, input) to reply text.
 * Kept separate from grammY so it can be tested without Telegram.
 */
export class BotHandlers {
  private logError: (msg: string, err: unknown) => void;
  private predictions: PredictionLogger;

  constructor(private deps: HandlerDeps) {
    this.logError = deps.logError ?? ((msg, err) => console.error(msg, err));
    this.predictions = new PredictionLogger(deps.prisma, this.logError);
  }

  /** Waits for background prediction-log writes to finish (used on shutdown and in tests). */
  idle(): Promise<void> {
    return this.predictions.idle();
  }

  /** Finds or creates the user for a Telegram account. Only the numeric Telegram id is stored. */
  private async userFor(telegramId: string) {
    return this.deps.prisma.user.upsert({ where: { telegramId }, create: { telegramId }, update: {} });
  }

  async start(telegramId: string): Promise<Reply> {
    await this.userFor(telegramId);
    return {
      text: [
        "Hi! I predict whether a waitlisted Indian Railways ticket will get confirmed.",
        "",
        "Send me your 10-digit PNR to see the odds. Tap “Track” and I'll message you when the waitlist moves, the odds change, or the chart is prepared.",
        "",
        "/help shows all commands.",
      ].join("\n"),
    };
  }

  /** Completes the "Connect Telegram" flow started on the website (t.me/<bot>?start=link_<token>). */
  async link(telegramId: string, token: string): Promise<Reply> {
    try {
      const result = await redeemTelegramLinkToken(this.deps.prisma, token, telegramId);
      if (result.status === "already-linked") return { text: "This Telegram chat is already linked to your website account. ✅" };
      const moved = result.movedTracks > 0 ? `\n\n${result.movedTracks} ticket(s) you were tracking here now also show in My trips on the website.` : "";
      return {
        text: `✅ Telegram is now linked to your website account.\n\nAlerts for tickets you track on the website will arrive here. Send /alerts off any time to pause them.${moved}`,
      };
    } catch (err) {
      return { text: this.errorText(err) };
    }
  }

  async checkPnr(pnr: string): Promise<Reply> {
    try {
      const { status } = await this.deps.lookup.lookup(pnr);
      const passengers = status.passengers.map((p) => {
        const input = predictionInput(status, p);
        const prediction = input ? predict(input) : null;
        if (input && prediction) this.predictions.log("PNR_CHECK", input, prediction);
        return { serial: p.serial, currentStatus: p.rawCurrentStatus, prediction };
      });
      const trackable = !status.chartPrepared && status.passengers.some((p) => p.status.kind !== "CNF");
      return { text: formatPnrReply(status, passengers), trackPnr: trackable ? pnr : undefined };
    } catch (err) {
      return { text: this.errorText(err) };
    }
  }

  async track(telegramId: string, pnr: string): Promise<Reply> {
    try {
      const user = await this.userFor(telegramId);
      const { track, created } = await this.deps.tracking.createTrack(user.id, pnr);
      const odds = track.lastProbability == null ? "" : `\nCurrent chance: ${pct(track.lastProbability)}`;
      const head = created ? "✅ Tracking started" : "You're already tracking this ticket";
      return {
        text: [
          head,
          `${journeyLine(track)} · ${formatDate(track.travelDate.toISOString().slice(0, 10))}`,
          `Status: ${track.currentStatus ?? "pending"}${odds}`,
          "",
          "I'll message you when it changes. /mytracks lists your tickets.",
        ].join("\n"),
      };
    } catch (err) {
      return { text: this.errorText(err) };
    }
  }

  private async activeTracks(telegramId: string) {
    const user = await this.userFor(telegramId);
    const tracks = await this.deps.tracking.listTracks(user.id);
    return { user, tracks: tracks.filter((t) => t.active) };
  }

  async myTracks(telegramId: string): Promise<Reply> {
    const { tracks } = await this.activeTracks(telegramId);
    return { text: formatTrackList(tracks) };
  }

  /** Stops the n-th ticket (1-based) as numbered in /mytracks. */
  async stop(telegramId: string, arg: string): Promise<Reply> {
    const n = Number(arg);
    const { user, tracks } = await this.activeTracks(telegramId);
    if (!Number.isInteger(n) || n < 1 || n > tracks.length) {
      return { text: tracks.length ? `Send /stop followed by a number from 1 to ${tracks.length}. /mytracks shows the list.` : formatTrackList([]) };
    }
    const t = tracks[n - 1];
    await this.deps.tracking.stopTrack(user.id, t.id);
    return { text: `Stopped tracking ${trainLabel(t)} on ${formatDate(t.travelDate.toISOString().slice(0, 10))}. Its PNR has been erased.` };
  }

  /** The user tapped an answer to "did your ticket confirm?". */
  async feedback(telegramId: string, trackId: string, result: OutcomeResult): Promise<Reply> {
    try {
      const user = await this.deps.prisma.user.findUnique({ where: { telegramId } });
      if (!user) return { text: "I couldn't find your account. Send /start and try again." };
      await this.deps.tracking.recordFeedback(user.id, trackId, result);
      return { text: `Thanks! I noted: ${FEEDBACK_LABELS[result]}. This helps make the predictions better.` };
    } catch (err) {
      return { text: this.errorText(err) };
    }
  }

  /** /deletedata asks first; /deletedata confirm erases the account and everything tied to it. */
  async deleteData(telegramId: string, arg: string): Promise<Reply> {
    const user = await this.deps.prisma.user.findUnique({ where: { telegramId } });
    if (!user) return { text: "I don't have any data stored for you." };
    const hasWebsiteAccount = !!(user.googleSub || user.email);

    if (arg.trim().toLowerCase() !== "confirm") {
      return {
        text: [
          "⚠️ This permanently deletes everything I have about you: your tracked tickets, their history and your alert settings.",
          ...(hasWebsiteAccount ? ["Your website account is linked to this chat, so it will be deleted too and you'll be logged out there."] : []),
          "",
          "To go ahead, send /deletedata confirm",
        ].join("\n"),
      };
    }
    await deleteAccount(this.deps.prisma, user.id);
    return { text: "✅ Everything has been deleted. You can start again any time by sending a PNR." };
  }

  async setAlerts(telegramId: string, arg: string): Promise<Reply> {
    const value = arg.trim().toLowerCase();
    if (value !== "on" && value !== "off") return { text: "Use /alerts on or /alerts off." };
    await this.deps.prisma.user.upsert({
      where: { telegramId },
      create: { telegramId, notifyTelegram: value === "on" },
      update: { notifyTelegram: value === "on" },
    });
    return { text: value === "on" ? "🔔 Telegram alerts are on." : "🔕 Telegram alerts are off. Your tickets are still tracked." };
  }

  /** Telegram tells us when a user blocks the bot: stop trying to message them. */
  async blocked(telegramId: string) {
    await this.deps.prisma.user.updateMany({ where: { telegramId }, data: { notifyTelegram: false } });
  }

  private errorText(err: unknown): string {
    if (err instanceof PnrNotFoundError)
      return "I couldn't find that PNR. Check the number: very old PNRs are flushed, and new ones can take a few minutes to appear.";
    if (err instanceof ProviderError) {
      this.logError("PNR provider failed", err);
      return "The PNR service isn't responding right now. Please try again in a few minutes.";
    }
    if (err instanceof HttpError && err.statusCode < 500) return err.message;
    this.logError("Bot handler failed", err);
    return "Something went wrong on my side. Please try again.";
  }
}

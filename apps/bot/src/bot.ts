import { Bot, GrammyError, InlineKeyboard, type Context } from "grammy";
import { LINK_PREFIX, parseFeedbackCallback } from "@wl/core";
import { HELP } from "./format.js";
import { PNR_RE, type BotHandlers, type Reply } from "./handlers.js";
import { RateLimiter } from "./rate-limit.js";

export interface BotOptions {
  /** PNR lookups allowed per user per minute (each one can cost a paid API call). */
  lookupsPerMinute?: number;
  logError?: (msg: string, err: unknown) => void;
}

const TOO_MANY = "You're checking PNRs too quickly. Please wait a minute and try again.";

export function createBot(token: string, handlers: BotHandlers, opts: BotOptions = {}) {
  const bot = new Bot(token);
  const limiter = new RateLimiter(opts.lookupsPerMinute ?? 5, 60_000);
  const logError = opts.logError ?? ((msg, err) => console.error(msg, err));

  // PNRs are personal: only work in one-to-one chats, never in groups.
  const pm = bot.chatType("private");
  const uid = (ctx: Context) => String(ctx.from!.id);

  const send = (ctx: Context, reply: Reply) =>
    ctx.reply(reply.text, {
      reply_markup: reply.trackPnr ? new InlineKeyboard().text("🔔 Track this ticket", `track:${reply.trackPnr}`) : undefined,
    });

  pm.command("start", async (ctx) => {
    // Deep link from the website's "Connect Telegram" button: /start link_<token>
    if (ctx.match.startsWith(LINK_PREFIX)) return send(ctx, await handlers.link(uid(ctx), ctx.match.slice(LINK_PREFIX.length)));
    return send(ctx, await handlers.start(uid(ctx)));
  });
  pm.command("help", (ctx) => ctx.reply(HELP));
  pm.command("mytracks", async (ctx) => send(ctx, await handlers.myTracks(uid(ctx))));
  pm.command("stop", async (ctx) => send(ctx, await handlers.stop(uid(ctx), ctx.match)));
  pm.command("deletedata", async (ctx) => send(ctx, await handlers.deleteData(uid(ctx), ctx.match)));
  pm.command("alerts", async (ctx) => send(ctx, await handlers.setAlerts(uid(ctx), ctx.match)));

  pm.command("track", async (ctx) => {
    const pnr = PNR_RE.exec(ctx.match)?.[1];
    if (!pnr) return ctx.reply("Send /track followed by your 10-digit PNR, e.g. /track 1234567890");
    if (!limiter.allow(uid(ctx))) return ctx.reply(TOO_MANY);
    await ctx.replyWithChatAction("typing");
    return send(ctx, await handlers.track(uid(ctx), pnr));
  });

  // Answer to "did your ticket confirm?" (sent by the worker after the travel date).
  pm.callbackQuery(/^fb:/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const answer = parseFeedbackCallback(ctx.callbackQuery.data);
    if (!answer) return;
    await ctx.editMessageReplyMarkup().catch(() => {}); // one answer per message
    return send(ctx, await handlers.feedback(uid(ctx), answer.trackId, answer.result));
  });

  pm.callbackQuery(/^track:(\d{10})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!limiter.allow(uid(ctx))) return ctx.reply(TOO_MANY);
    // Remove the button so the same ticket isn't tracked twice from one message.
    await ctx.editMessageReplyMarkup().catch(() => {});
    return send(ctx, await handlers.track(uid(ctx), ctx.match[1]));
  });

  pm.on("message:text", async (ctx) => {
    const pnr = PNR_RE.exec(ctx.message.text)?.[1];
    if (!pnr) return ctx.reply("Send me a 10-digit PNR to check it, or /help for commands.");
    if (!limiter.allow(uid(ctx))) return ctx.reply(TOO_MANY);
    await ctx.replyWithChatAction("typing");
    return send(ctx, await handlers.checkPnr(pnr));
  });

  bot.catch(async ({ ctx, error }) => {
    // 403 = the user blocked the bot: stop sending them alerts.
    if (error instanceof GrammyError && error.error_code === 403 && ctx.from) {
      await handlers.blocked(String(ctx.from.id)).catch(() => {});
      return;
    }
    logError("Telegram update failed", error);
  });

  return bot;
}

export const COMMANDS = [
  { command: "track", description: "Track a PNR and get alerts" },
  { command: "mytracks", description: "Tickets you're tracking" },
  { command: "stop", description: "Stop tracking a ticket" },
  { command: "alerts", description: "Turn alerts on or off" },
  { command: "deletedata", description: "Delete all my data" },
  { command: "help", description: "How to use this bot" },
];

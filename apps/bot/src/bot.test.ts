import { describe, expect, it, vi } from "vitest";
import type { Update, UserFromGetMe } from "grammy/types";
import { createBot } from "./bot.js";
import type { BotHandlers } from "./handlers.js";

const PNR = "4409876543";
const ME = { id: 1, is_bot: true, first_name: "WL", username: "wl_test_bot" } as UserFromGetMe;
const from = { id: 42, is_bot: false, first_name: "A" };

function setup(lookupsPerMinute = 5) {
  const handlers = {
    checkPnr: vi.fn(async (pnr: string) => ({ text: `odds for ${pnr}`, trackPnr: pnr })),
    track: vi.fn(async () => ({ text: "tracking" })),
    myTracks: vi.fn(async () => ({ text: "list" })),
    stop: vi.fn(async () => ({ text: "stopped" })),
    start: vi.fn(async () => ({ text: "hi" })),
    link: vi.fn(async () => ({ text: "linked" })),
    deleteData: vi.fn(async () => ({ text: "gone" })),
    feedback: vi.fn(async () => ({ text: "thanks" })),
    setAlerts: vi.fn(async () => ({ text: "ok" })),
    blocked: vi.fn(async () => {}),
  };
  const bot = createBot("123:fake", handlers as unknown as BotHandlers, { lookupsPerMinute });
  bot.botInfo = ME;
  const calls: { method: string; payload: Record<string, unknown> }[] = [];
  // Intercept every Bot API call instead of sending it to Telegram.
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    return { ok: true, result: true } as never;
  });
  const sent = () => calls.filter((c) => c.method === "sendMessage").map((c) => c.payload);
  return { bot, handlers, calls, sent };
}

let updateId = 0;
function message(text: string, chatType: "private" | "group" = "private"): Update {
  const command = text.startsWith("/") ? [{ type: "bot_command" as const, offset: 0, length: text.split(" ")[0].length }] : undefined;
  return {
    update_id: ++updateId,
    message: {
      message_id: updateId, date: 0, from, text, entities: command,
      chat: chatType === "private" ? { id: 42, type: "private", first_name: "A" } : { id: -7, type: "group", title: "G" },
    },
  } as Update;
}

describe("bot wiring", () => {
  it("passes /deletedata and its argument to the handler", async () => {
    const { bot, handlers, sent } = setup();
    await bot.handleUpdate(message("/deletedata confirm"));
    expect(handlers.deleteData).toHaveBeenCalledWith("42", "confirm");
    expect(sent()[0].text).toBe("gone");
  });

  it("routes /start link_<token> to account linking, and a plain /start to the welcome", async () => {
    const { bot, handlers, sent } = setup();
    await bot.handleUpdate(message("/start link_abc-DEF_123"));
    expect(handlers.link).toHaveBeenCalledWith("42", "abc-DEF_123");
    expect(handlers.start).not.toHaveBeenCalled();
    expect(sent()[0].text).toBe("linked");

    await bot.handleUpdate(message("/start"));
    expect(handlers.start).toHaveBeenCalledWith("42");
  });

  it("answers a PNR with the odds and a Track button", async () => {
    const { bot, handlers, sent } = setup();
    await bot.handleUpdate(message(`pnr ${PNR}`));
    expect(handlers.checkPnr).toHaveBeenCalledWith(PNR);
    const [reply] = sent();
    expect(reply.text).toBe(`odds for ${PNR}`);
    expect(JSON.stringify(reply.reply_markup)).toContain(`track:${PNR}`);
  });

  it("ignores group chats so PNRs aren't handled in public", async () => {
    const { bot, handlers, calls } = setup();
    await bot.handleUpdate(message(PNR, "group"));
    expect(handlers.checkPnr).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it("routes commands with their arguments", async () => {
    const { bot, handlers } = setup();
    await bot.handleUpdate(message(`/track ${PNR}`));
    await bot.handleUpdate(message("/stop 2"));
    await bot.handleUpdate(message("/alerts off"));
    expect(handlers.track).toHaveBeenCalledWith("42", PNR);
    expect(handlers.stop).toHaveBeenCalledWith("42", "2");
    expect(handlers.setAlerts).toHaveBeenCalledWith("42", "off");
  });

  it("tracks from the button press", async () => {
    const { bot, handlers, calls } = setup();
    await bot.handleUpdate({
      update_id: ++updateId,
      callback_query: {
        id: "cb1", from, chat_instance: "x", data: `track:${PNR}`,
        message: { message_id: 9, date: 0, chat: { id: 42, type: "private", first_name: "A" }, text: "odds" },
      },
    } as Update);
    expect(handlers.track).toHaveBeenCalledWith("42", PNR);
    expect(calls.map((c) => c.method)).toContain("answerCallbackQuery");
  });

  it("records a tapped feedback answer and removes the buttons; ignores a malformed one", async () => {
    const { bot, handlers, calls, sent } = setup();
    const press = (data: string) =>
      bot.handleUpdate({
        update_id: ++updateId,
        callback_query: {
          id: "cb2", from, chat_instance: "x", data,
          message: { message_id: 9, date: 0, chat: { id: 42, type: "private", first_name: "A" }, text: "Did your ticket confirm?" },
        },
      } as Update);

    await press("fb:cmxt0gy3d0001:C");
    expect(handlers.feedback).toHaveBeenCalledWith("42", "cmxt0gy3d0001", "CONFIRMED");
    expect(calls.map((c) => c.method)).toContain("editMessageReplyMarkup");
    expect(sent().at(-1)?.text).toBe("thanks");

    await press("fb:cmxt0gy3d0001:Z");
    expect(handlers.feedback).toHaveBeenCalledTimes(1);
  });

  it("rate-limits PNR lookups per user", async () => {
    const { bot, handlers, sent } = setup(2);
    for (let i = 0; i < 3; i++) await bot.handleUpdate(message(PNR));
    expect(handlers.checkPnr).toHaveBeenCalledTimes(2);
    expect(sent().at(-1)?.text).toContain("too quickly");
  });
});

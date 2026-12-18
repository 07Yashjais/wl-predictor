import { describe, expect, it, vi } from "vitest";
import { TelegramNotifier, TelegramSendError } from "./telegram.js";

const target = { id: "u1", telegramId: "12345", notifyTelegram: true, notifyPush: false };

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe("TelegramNotifier", () => {
  it("posts the message to the user's chat and reports the channel", async () => {
    const fetchFn = fakeFetch(200, { ok: true });
    const channels = await new TelegramNotifier("TOKEN", fetchFn).send(target, "hello");

    expect(channels).toEqual(["TELEGRAM"]);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/botTOKEN/sendMessage");
    expect(JSON.parse(init.body as string)).toMatchObject({ chat_id: "12345", text: "hello" });
  });

  it("sends buttons as an inline keyboard, one per row, and no keyboard when there are none", async () => {
    const fetchFn = fakeFetch(200, { ok: true });
    const n = new TelegramNotifier("TOKEN", fetchFn);
    await n.send(target, "q", { buttons: [{ text: "Yes", data: "fb:a:C" }, { text: "No", data: "fb:a:X" }] });
    await n.send(target, "plain");
    const body = (i: number) => JSON.parse((fetchFn.mock.calls[i] as unknown as [string, RequestInit])[1].body as string);
    expect(body(0).reply_markup).toEqual({ inline_keyboard: [[{ text: "Yes", callback_data: "fb:a:C" }], [{ text: "No", callback_data: "fb:a:X" }]] });
    expect(body(1).reply_markup).toBeUndefined();
  });

  it("skips users without Telegram or with Telegram alerts off", async () => {
    const fetchFn = fakeFetch(200, { ok: true });
    const n = new TelegramNotifier("TOKEN", fetchFn);
    expect(await n.send({ ...target, telegramId: null }, "x")).toEqual([]);
    expect(await n.send({ ...target, notifyTelegram: false }, "x")).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("throws without leaking the token when Telegram refuses", async () => {
    const fetchFn = fakeFetch(403, { ok: false, description: "Forbidden: bot was blocked by the user" });
    const err = await new TelegramNotifier("SECRET", fetchFn).send(target, "x").catch((e) => e);
    expect(err).toBeInstanceOf(TelegramSendError);
    expect(err.status).toBe(403);
    expect(err.message).toContain("blocked");
    expect(err.message).not.toContain("SECRET");
  });
});

describe("createNotifierFromEnv", () => {
  it("only adds Telegram when a bot token is configured", async () => {
    const { createNotifierFromEnv } = await import("../config.js");
    expect(createNotifierFromEnv(() => {}, () => {}, {}).channels).toEqual(["log"]);
    expect(createNotifierFromEnv(() => {}, () => {}, { TELEGRAM_BOT_TOKEN: "t" }).channels).toEqual(["log", "telegram"]);
  });

  it("reports a failing channel instead of swallowing it", async () => {
    const { MultiNotifier } = await import("./notifier.js");
    const errors: unknown[] = [];
    const failing = { send: async () => Promise.reject(new Error("down")) };
    const working = { send: async () => ["TELEGRAM" as const] };
    const channels = await new MultiNotifier([failing, working], (e) => errors.push(e)).send(target, "x");
    expect(channels).toEqual(["TELEGRAM"]);
    expect(errors).toHaveLength(1);
  });
});

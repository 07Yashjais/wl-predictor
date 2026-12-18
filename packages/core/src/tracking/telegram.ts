import type { Channel, Notifier, NotifyTarget, SendExtra } from "./notifier.js";

export class TelegramSendError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TelegramSendError";
  }
}

type FetchFn = typeof fetch;

/**
 * Sends alerts through the Telegram Bot API (sendMessage).
 * Only needs the bot token, so the worker can deliver without running the bot itself.
 */
export class TelegramNotifier implements Notifier {
  constructor(
    private token: string,
    private fetchFn: FetchFn = fetch,
    private apiBase = "https://api.telegram.org",
  ) {}

  async send(target: NotifyTarget, message: string, extra?: SendExtra): Promise<Channel[]> {
    if (!target.notifyTelegram || !target.telegramId) return [];

    const res = await this.fetchFn(`${this.apiBase}/bot${this.token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: target.telegramId,
        text: message,
        disable_web_page_preview: true,
        ...(extra?.buttons?.length
          ? { reply_markup: { inline_keyboard: extra.buttons.map((b) => [{ text: b.text, callback_data: b.data }]) } }
          : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Never include the token in errors: the URL contains it, so only report the status and description.
      const body = (await res.json().catch(() => ({}))) as { description?: string };
      throw new TelegramSendError(`Telegram sendMessage failed: ${res.status} ${body.description ?? ""}`.trim(), res.status);
    }
    return ["TELEGRAM"];
  }
}

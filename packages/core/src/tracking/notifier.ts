export type Channel = "TELEGRAM" | "WEB_PUSH";

export interface NotifyTarget {
  id: string;
  telegramId: string | null;
  notifyTelegram: boolean;
  notifyPush: boolean;
}

/** Delivers an alert and returns the channels it actually reached. */
export interface Notifier {
  send(target: NotifyTarget, message: string): Promise<Channel[]>;
}

/** Placeholder until the Telegram bot exists: logs the alert, delivers nowhere. */
export class LogNotifier implements Notifier {
  constructor(private log: (msg: string) => void = console.log) {}
  async send(target: NotifyTarget, message: string): Promise<Channel[]> {
    this.log(`[alert -> user ${target.id}] ${message.replace(/\n/g, " | ")}`);
    return [];
  }
}

/** Sends through several notifiers and merges the channels reached. One failing channel doesn't block the others. */
export class MultiNotifier implements Notifier {
  constructor(
    private notifiers: Notifier[],
    private onError: (err: unknown, target: NotifyTarget) => void = (err) => console.error("Notifier failed", err),
  ) {}
  async send(target: NotifyTarget, message: string): Promise<Channel[]> {
    const results = await Promise.allSettled(this.notifiers.map((n) => n.send(target, message)));
    return results.flatMap((r) => {
      if (r.status === "fulfilled") return r.value;
      this.onError(r.reason, target);
      return [];
    });
  }
}

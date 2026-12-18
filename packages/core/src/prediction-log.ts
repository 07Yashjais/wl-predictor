import type { PrismaClient } from "@wl/db";
import type { PredictRequest, PredictResponse } from "@wl/shared";

export type PredictionSource = "PREDICT" | "PNR_CHECK" | "TRACK";

/**
 * Saves every prediction with its inputs to predictions_log, so we can later measure
 * how good the predictions were and retrain the model.
 *
 * Only the prediction inputs are stored (train, date, class, quota, WL type/position,
 * passenger count). Never the PNR, and never passenger names.
 *
 * Logging is best effort: it runs in the background and a failure is reported through
 * logError but never reaches the user, so a database hiccup can't break a prediction.
 */
export class PredictionLogger {
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly prisma: PrismaClient,
    private readonly logError: (msg: string, err: unknown) => void = () => {},
  ) {}

  /** Starts the write and returns immediately. Use `record` when you need to wait for it. */
  log(source: PredictionSource, input: PredictRequest, prediction: PredictResponse): void {
    const write = this.record(source, input, prediction).finally(() => this.pending.delete(write));
    this.pending.add(write);
  }

  /** Resolves once every write started by `log` has finished. Call it on shutdown, and in tests. */
  async idle(): Promise<void> {
    while (this.pending.size > 0) await Promise.all([...this.pending]);
  }

  /** Writes one row; resolves even if the write fails (the error goes to logError). */
  async record(source: PredictionSource, input: PredictRequest, prediction: PredictResponse): Promise<void> {
    try {
      await this.prisma.predictionLog.create({
        data: {
          source,
          inputs: input,
          probability: prediction.probability,
          rangeLow: prediction.range[0],
          rangeHigh: prediction.range[1],
          modelVersion: prediction.modelVersion,
        },
      });
    } catch (err) {
      this.logError("Could not save prediction log", err);
    }
  }
}

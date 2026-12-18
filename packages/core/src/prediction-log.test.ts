import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@wl/db";
import { predict } from "@wl/predictor";
import type { PredictRequest } from "@wl/shared";
import { PredictionLogger } from "./prediction-log.js";

const input: PredictRequest = {
  trainNumber: "12301", travelDate: "2027-03-01", travelClass: "3A", quota: "GN", wlType: "GNWL", wlPosition: 12, passengers: 1,
};

beforeEach(async () => {
  await prisma.$executeRawUnsafe("TRUNCATE predictions_log CASCADE");
});
afterAll(() => prisma.$disconnect());

describe("PredictionLogger", () => {
  it("saves the inputs, the prediction and the model version", async () => {
    const prediction = predict(input);
    await new PredictionLogger(prisma).record("PREDICT", input, prediction);
    const [row] = await prisma.predictionLog.findMany();
    expect(row).toMatchObject({
      source: "PREDICT", trackedPnrId: null, inputs: input,
      probability: prediction.probability, rangeLow: prediction.range[0], rangeHigh: prediction.range[1],
      modelVersion: prediction.modelVersion,
    });
  });

  it("log() writes in the background and idle() waits for it", async () => {
    const logger = new PredictionLogger(prisma);
    logger.log("PNR_CHECK", input, predict(input));
    logger.log("PNR_CHECK", input, predict(input));
    await logger.idle();
    expect(await prisma.predictionLog.count({ where: { source: "PNR_CHECK" } })).toBe(2);
  });

  it("never throws when the write fails, and reports the error instead", async () => {
    const logError = vi.fn();
    const broken = { predictionLog: { create: () => Promise.reject(new Error("db down")) } } as unknown as typeof prisma;
    await expect(new PredictionLogger(broken, logError).record("PNR_CHECK", input, predict(input))).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledOnce();
  });
});

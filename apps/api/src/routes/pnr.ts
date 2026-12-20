import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { predict } from "@wl/predictor";
import { predictionInput, type PnrLookup, type PredictionLogger } from "@wl/core";

export const pnrBodySchema = z.object({ pnr: z.string().regex(/^\d{10}$/, "PNR must be 10 digits") });

/** Each uncached check is a paid provider call, so this route gets a much tighter limit than the rest of the API. */
export const PNR_CHECK_LIMIT = { max: 10, timeWindow: "10 minutes" } as const;

export async function pnrRoutes(app: FastifyInstance, opts: { lookup: PnrLookup; predictions: PredictionLogger }) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/pnr/check",
    {
      schema: { body: pnrBodySchema },
      config: {
        rateLimit: {
          ...PNR_CHECK_LIMIT,
          errorResponseBuilder: (_req, ctx) => ({
            statusCode: 429,
            error: "Too Many Requests",
            message: `You've checked a lot of tickets. Please try again in ${Math.ceil(ctx.ttl / 60000)} minute(s).`,
          }),
        },
      },
    },
    async (req) => {
    const { pnrHash, status, cached } = await opts.lookup.lookup(req.body.pnr);

    const passengers = status.passengers.map((p) => {
      const input = predictionInput(status, p);
      const prediction = input ? predict(input) : null;
      if (input && prediction) opts.predictions.log("PNR_CHECK", input, prediction);
      return { serial: p.serial, currentStatus: p.rawCurrentStatus, status: p.status, prediction };
    });

    return {
      pnrHash,
      cached,
      journey: {
        trainNumber: status.trainNumber, trainName: status.trainName, travelDate: status.travelDate,
        from: status.from, to: status.to, boardingPoint: status.boardingPoint,
        travelClass: status.travelClass, quota: status.quota, chartPrepared: status.chartPrepared,
      },
      passengers,
    };
  });
}

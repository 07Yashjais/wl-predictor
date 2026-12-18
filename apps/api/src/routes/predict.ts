import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { predictRequestSchema, predictResponseSchema } from "@wl/shared";
import { predict } from "@wl/predictor";
import type { PredictionLogger } from "@wl/core";

export async function predictRoutes(app: FastifyInstance, opts: { predictions: PredictionLogger }) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/predict",
    { schema: { body: predictRequestSchema, response: { 200: predictResponseSchema } } },
    async (req) => {
      const prediction = predict(req.body);
      opts.predictions.log("PREDICT", req.body, prediction);
      return prediction;
    },
  );
}

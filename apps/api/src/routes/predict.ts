import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { predictRequestSchema, predictResponseSchema } from "@wl/shared";
import { predict } from "@wl/predictor";

export async function predictRoutes(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/predict",
    { schema: { body: predictRequestSchema, response: { 200: predictResponseSchema } } },
    async (req) => predict(req.body),
  );
}

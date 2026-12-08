import { z } from "zod";

export const WL_TYPES = ["GNWL", "RLWL", "PQWL", "TQWL", "RAC"] as const;
export const CLASSES = ["SL", "3E", "3A", "2A", "1A", "CC", "EC", "2S"] as const;
export const QUOTAS = ["GN", "TQ", "PT", "LD", "SS"] as const;

export const predictRequestSchema = z.object({
  trainNumber: z.string().regex(/^\d{5}$/),
  travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  travelClass: z.enum(CLASSES),
  quota: z.enum(QUOTAS).default("GN"),
  wlType: z.enum(WL_TYPES),
  wlPosition: z.number().int().min(1).max(500),
  passengers: z.number().int().min(1).max(6).default(1),
});
export type PredictRequest = z.infer<typeof predictRequestSchema>;

export const predictResponseSchema = z.object({
  probability: z.number().min(0).max(1),
  range: z.tuple([z.number(), z.number()]),
  reasons: z.array(z.object({ label: z.string(), impact: z.number() })),
  modelVersion: z.string(),
});
export type PredictResponse = z.infer<typeof predictResponseSchema>;

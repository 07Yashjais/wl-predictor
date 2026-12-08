import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { CLASSES, QUOTAS, type PredictRequest } from "@wl/shared";
import { predict } from "@wl/predictor";
import type { Cache } from "../lib/cache.js";
import { hashPnr } from "../lib/hash.js";
import type { PnrProvider, PnrStatus } from "../providers/types.js";

const CACHE_TTL_SECONDS = 600;

export async function pnrRoutes(app: FastifyInstance, opts: { provider: PnrProvider; cache: Cache }) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/pnr/check",
    { schema: { body: z.object({ pnr: z.string().regex(/^\d{10}$/, "PNR must be 10 digits") }) } },
    async (req) => {
      const pnrHash = hashPnr(req.body.pnr);
      const key = `pnr:${pnrHash}`;

      const hit = await opts.cache.get(key);
      const cached = hit !== null;
      let status: PnrStatus;
      if (hit) {
        status = JSON.parse(hit) as PnrStatus;
      } else {
        status = await opts.provider.getStatus(req.body.pnr);
        await opts.cache.set(key, JSON.stringify(status), CACHE_TTL_SECONDS);
      }

      const travelClass = CLASSES.find((c) => c === status.travelClass);
      const quota = QUOTAS.find((q) => q === status.quota) ?? "GN";

      const passengers = status.passengers.map((p) => {
        let prediction = null;
        if (travelClass && (p.status.kind === "WL" || (p.status.kind === "RAC" && p.status.position))) {
          const input: PredictRequest = {
            trainNumber: status.trainNumber,
            travelDate: status.travelDate,
            travelClass,
            quota,
            wlType: p.status.kind === "WL" ? p.status.wlType : "RAC",
            wlPosition: p.status.kind === "WL" ? p.status.position : (p.status as { position: number }).position,
            passengers: Math.min(6, Math.max(1, status.passengers.length)),
          };
          prediction = predict(input);
        }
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
    },
  );
}

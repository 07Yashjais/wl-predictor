import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { PrismaClient } from "@wl/db";
import type { TrackingService } from "@wl/core";
import { requireUser } from "../auth.js";
import { pnrBodySchema } from "./pnr.js";

const idParams = z.object({ id: z.string().min(1).max(64) });

export async function trackRoutes(app: FastifyInstance, opts: { tracking: TrackingService; prisma: PrismaClient }) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const { tracking, prisma } = opts;

  r.post("/tracks", { schema: { body: pnrBodySchema } }, async (req, reply) => {
    const userId = await requireUser(req, prisma);
    const { track, created } = await tracking.createTrack(userId, req.body.pnr);
    return reply.code(created ? 201 : 200).send(track);
  });

  r.get("/tracks", async (req) => tracking.listTracks(await requireUser(req, prisma)));

  r.get("/tracks/:id/history", { schema: { params: idParams } }, async (req) =>
    tracking.history(await requireUser(req, prisma), req.params.id),
  );

  r.delete("/tracks/:id", { schema: { params: idParams } }, async (req, reply) => {
    await tracking.stopTrack(await requireUser(req, prisma), req.params.id);
    return reply.code(204).send();
  });
}

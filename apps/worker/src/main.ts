import "./env.js";
import { Queue, Worker } from "bullmq";
import { pino } from "pino";
import { prisma } from "@wl/db";
import { createCacheFromEnv, createProviderFromEnv, LogNotifier, PnrLookup, TrackingService } from "@wl/core";
import { createProcessor, POLL_JOB, QUEUE_NAME, SCAN_JOB } from "./jobs.js";
import { redisConnection } from "./redis.js";

const log = pino({ name: "worker" });
const SCAN_EVERY_MS = Number(process.env.SCAN_EVERY_MS ?? 5 * 60_000);

if (!process.env.REDIS_URL) throw new Error("REDIS_URL is required for the worker");
const connection = redisConnection(process.env.REDIS_URL);

const { provider, name: providerName } = createProviderFromEnv();
const tracking = new TrackingService({
  prisma,
  lookup: new PnrLookup(provider, createCacheFromEnv()),
  notifier: new LogNotifier((msg) => log.info(msg)),
  logError: (msg, err) => log.error({ err }, msg),
});

const queue = new Queue(QUEUE_NAME, { connection });

const processor = createProcessor({
  tracking,
  enqueue: (jobs) =>
    queue.addBulk(
      jobs.map((j) => ({
        name: j.name,
        data: j.data,
        opts: {
          jobId: j.jobId,
          attempts: 3,
          backoff: { type: "exponential", delay: 60_000 },
          removeOnComplete: 1000,
          removeOnFail: 1000,
        },
      })),
    ),
});

const worker = new Worker(QUEUE_NAME, processor, {
  connection,
  concurrency: 2,
  // Protects the paid PNR API: at most 5 jobs per second across all workers.
  limiter: { max: 5, duration: 1000 },
});

worker.on("completed", (job, result) => {
  if (job.name === POLL_JOB || (result as { enqueued?: number })?.enqueued) log.info({ job: job.name, result }, "done");
});
worker.on("failed", (job, err) =>
  log.warn({ job: job?.name, data: job?.data, attempt: job?.attemptsMade, err: err.message }, "job failed"),
);

await queue.upsertJobScheduler(
  SCAN_JOB,
  { every: SCAN_EVERY_MS },
  { name: SCAN_JOB, opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
log.info({ provider: providerName, scanEveryMs: SCAN_EVERY_MS }, "worker started");

async function shutdown(signal: string) {
  log.info({ signal }, "shutting down");
  await worker.close();
  await queue.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

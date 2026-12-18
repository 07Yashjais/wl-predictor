import { describe, expect, it } from "vitest";
import { createProcessor, POLL_JOB, pollJobId, SCAN_JOB, type PollJobSpec, type TrackingPort } from "./jobs.js";
import { redisConnection } from "./redis.js";

const lease = new Date("2026-12-10T10:30:00Z");

function setup(claimed: { id: string; leaseUntil: Date }[] = [], feedback: () => Promise<number> = async () => 0) {
  const polled: string[] = [];
  const enqueued: PollJobSpec[] = [];
  const tracking: TrackingPort = {
    claimDueTracks: async () => claimed,
    pollTrack: async (id) => {
      polled.push(id);
      return "polled";
    },
    sendFeedbackPrompts: feedback,
  };
  const errors: string[] = [];
  const run = createProcessor({ tracking, enqueue: async (jobs) => void enqueued.push(...jobs), logError: (m) => errors.push(m) });
  return { run, polled, enqueued, errors };
}

describe("processor", () => {
  it("scan enqueues one poll job per claimed track, with a claim-unique job id", async () => {
    const { run, enqueued } = setup([{ id: "t1", leaseUntil: lease }, { id: "t2", leaseUntil: lease }]);
    expect(await run({ name: SCAN_JOB, data: {} })).toEqual({ enqueued: 2, feedbackSent: 0 });
    expect(enqueued).toEqual([
      { name: POLL_JOB, data: { trackId: "t1" }, jobId: pollJobId("t1", lease) },
      { name: POLL_JOB, data: { trackId: "t2" }, jobId: pollJobId("t2", lease) },
    ]);
    expect(enqueued[0]!.jobId).toBe(`poll-t1-${lease.getTime()}`);
  });

  it("scan with nothing due enqueues nothing", async () => {
    const { run, enqueued } = setup();
    expect(await run({ name: SCAN_JOB, data: {} })).toEqual({ enqueued: 0, feedbackSent: 0 });
    expect(enqueued).toHaveLength(0);
  });

  it("scan also sends feedback prompts and reports how many", async () => {
    const { run } = setup([], async () => 3);
    expect(await run({ name: SCAN_JOB, data: {} })).toEqual({ enqueued: 0, feedbackSent: 3 });
  });

  it("a failing feedback prompt doesn't fail the scan or lose the polls", async () => {
    const { run, enqueued, errors } = setup([{ id: "t1", leaseUntil: lease }], async () => {
      throw new Error("boom");
    });
    expect(await run({ name: SCAN_JOB, data: {} })).toEqual({ enqueued: 1, feedbackSent: 0 });
    expect(enqueued).toHaveLength(1);
    expect(errors).toEqual(["Feedback prompts failed"]);
  });

  it("poll job polls the track", async () => {
    const { run, polled } = setup();
    expect(await run({ name: POLL_JOB, data: { trackId: "t9" } })).toEqual({ trackId: "t9", result: "polled" });
    expect(polled).toEqual(["t9"]);
  });

  it("unknown jobs fail loudly", async () => {
    await expect(setup().run({ name: "nope", data: {} })).rejects.toThrow(/Unknown job/);
  });
});

describe("redisConnection", () => {
  it("parses redis URLs", () => {
    expect(redisConnection("redis://localhost:6390")).toMatchObject({ host: "localhost", port: 6390, maxRetriesPerRequest: null });
    expect(redisConnection("rediss://default:p%40ss@x.upstash.io:6379")).toMatchObject({
      host: "x.upstash.io", username: "default", password: "p@ss", tls: {},
    });
  });
});

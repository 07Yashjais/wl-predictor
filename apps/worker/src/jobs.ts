import type { PollResult } from "@wl/core";

export const QUEUE_NAME = "wl-tracking";
export const SCAN_JOB = "scan-due";
export const POLL_JOB = "poll-track";

export interface PollJobData {
  trackId: string;
}

/** What the processor needs from the tracking service (kept narrow for testing). */
export interface TrackingPort {
  claimDueTracks(limit?: number, leaseMinutes?: number): Promise<{ id: string; leaseUntil: Date }[]>;
  pollTrack(trackId: string): Promise<PollResult>;
  /** Asks users how tickets whose journey has passed turned out. Returns how many were asked. */
  sendFeedbackPrompts(): Promise<number>;
}

export interface PollJobSpec {
  name: typeof POLL_JOB;
  data: PollJobData;
  jobId: string;
}

/** Job id is unique per claim, so BullMQ never holds two jobs for the same claim. */
export const pollJobId = (trackId: string, leaseUntil: Date) => `poll-${trackId}-${leaseUntil.getTime()}`;

export function createProcessor(deps: {
  tracking: TrackingPort;
  enqueue: (jobs: PollJobSpec[]) => Promise<unknown>;
  logError?: (msg: string, err: unknown) => void;
}) {
  return async (job: { name: string; data: unknown }) => {
    switch (job.name) {
      case SCAN_JOB: {
        const claimed = await deps.tracking.claimDueTracks();
        if (claimed.length > 0) {
          await deps.enqueue(
            claimed.map(({ id, leaseUntil }) => ({ name: POLL_JOB, data: { trackId: id }, jobId: pollJobId(id, leaseUntil) })),
          );
        }
        // Feedback prompts ride on the same periodic scan. A failure here must not fail the scan or its polls.
        const feedbackSent = await deps.tracking.sendFeedbackPrompts().catch((err) => {
          deps.logError?.("Feedback prompts failed", err);
          return 0;
        });
        return { enqueued: claimed.length, feedbackSent };
      }
      case POLL_JOB: {
        const { trackId } = job.data as PollJobData;
        return { trackId, result: await deps.tracking.pollTrack(trackId) };
      }
      default:
        throw new Error(`Unknown job: ${job.name}`);
    }
  };
}

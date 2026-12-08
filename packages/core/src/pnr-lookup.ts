import type { Cache } from "./cache.js";
import { hashPnr } from "./hash.js";
import type { PnrProvider, PnrStatus } from "./providers/types.js";

export interface LookupResult {
  pnrHash: string;
  status: PnrStatus;
  cached: boolean;
}

/** Provider + cache. Cache keys use the PNR hash, never the raw PNR. */
export class PnrLookup {
  constructor(
    private provider: PnrProvider,
    private cache: Cache,
    private ttlSeconds = 600,
  ) {}

  async lookup(pnr: string): Promise<LookupResult> {
    const pnrHash = hashPnr(pnr);
    const key = `pnr:${pnrHash}`;
    const hit = await this.cache.get(key);
    if (hit) return { pnrHash, status: JSON.parse(hit) as PnrStatus, cached: true };

    const status = await this.provider.getStatus(pnr);
    await this.cache.set(key, JSON.stringify(status), this.ttlSeconds);
    return { pnrHash, status, cached: false };
  }
}

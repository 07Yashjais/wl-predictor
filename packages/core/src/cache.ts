import { Redis } from "ioredis";

export interface Cache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}

export class MemoryCache implements Cache {
  private store = new Map<string, { value: string; expires: number }>();
  async get(key: string) {
    const hit = this.store.get(key);
    if (!hit || hit.expires < Date.now()) return null;
    return hit.value;
  }
  async set(key: string, value: string, ttl: number) {
    this.store.set(key, { value, expires: Date.now() + ttl * 1000 });
  }
}

/** Redis cache that never throws: if Redis is down, the app just runs uncached. */
export class RedisCache implements Cache {
  private redis: Redis;
  constructor(url: string) {
    this.redis = new Redis(url, { maxRetriesPerRequest: 1, lazyConnect: true, enableOfflineQueue: false });
    this.redis.on("error", () => {});
  }
  async get(key: string) {
    try {
      if (this.redis.status === "wait") await this.redis.connect();
      return await this.redis.get(key);
    } catch {
      return null;
    }
  }
  async set(key: string, value: string, ttl: number) {
    try {
      if (this.redis.status === "wait") await this.redis.connect();
      await this.redis.set(key, value, "EX", ttl);
    } catch {
      /* uncached */
    }
  }
}

/** No caching at all (tests, or when every call must hit the provider). */
export class NullCache implements Cache {
  async get() {
    return null;
  }
  async set() {}
}

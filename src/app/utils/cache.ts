interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

/**
 * In-memory TTL cache implementing the Cache-Aside pattern for read-heavy endpoints.
 * Callers check `appCache.get(key)` before querying PostgreSQL, populate on miss via
 * `appCache.set(key, data, ttlMs)`, and invalidate prefixes on writes.
 *
 * In multi-instance production deployments, this class interface can be swapped
 * cleanly to Redis (`ioredis`) without changing service-layer call sites.
 */
export class TTLCache {
  private readonly store = new Map<string, CacheEntry>();

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs = 30_000): void {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  invalidate(key: string): void {
    this.store.delete(key);
  }

  invalidateByPrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }
}

export const appCache = new TTLCache();

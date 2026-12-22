import type { Request, RequestHandler, Response } from 'express';

export interface SlidingWindowOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}

export interface TokenBucketOptions {
  bucketCapacity: number;
  refillRatePerSec: number;
}

interface TokenBucketState {
  tokens: number;
  lastRefillTime: number;
}

const isRateLimitDisabled = (): boolean => process.env.DISABLE_RATE_LIMIT === 'true';

const getClientIp = (req: Request): string => {
  if (req.ip && req.ip.trim().length > 0) {
    return req.ip.trim();
  }
  return req.socket.remoteAddress || 'unknown';
};

const sendRateLimitExceeded = (res: Response, retryAfterSec: number): void => {
  res.setHeader('Retry-After', String(retryAfterSec));
  res.setHeader('X-RateLimit-Remaining', '0');
  res.status(429).json({
    success: false,
    statusCode: 429,
    message: 'Too many requests. Please try again later.',
  });
};

/**
 * Sliding Window Log rate limiter.
 * Tracks individual request timestamps inside the trailing `windowMs` interval,
 * preventing the Fixed Window boundary burst problem on sensitive auth/booking routes.
 */
export const createSlidingWindowLimiter = (options: SlidingWindowOptions): RequestHandler => {
  const { windowMs, maxRequests, keyPrefix } = options;
  const requestLog = new Map<string, number[]>();

  return (req, res, next): void => {
    if (isRateLimitDisabled()) {
      next();
      return;
    }

    const now = Date.now();
    const key = `${keyPrefix}:${getClientIp(req)}`;
    const timestamps = requestLog.get(key) ?? [];
    const validTimestamps = timestamps.filter((ts) => now - ts < windowMs);

    res.setHeader('X-RateLimit-Policy', 'sliding-window');
    res.setHeader('X-RateLimit-Limit', String(maxRequests));

    if (validTimestamps.length >= maxRequests) {
      const oldestTimestamp = validTimestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldestTimestamp)) / 1000));
      requestLog.set(key, validTimestamps);
      sendRateLimitExceeded(res, retryAfterSec);
      return;
    }

    validTimestamps.push(now);
    requestLog.set(key, validTimestamps);
    res.setHeader('X-RateLimit-Remaining', String(maxRequests - validTimestamps.length));
    next();
  };
};

/**
 * Token Bucket rate limiter with lazy refill.
 * Allows short, smooth bursts up to `bucketCapacity` while enforcing a steady
 * average throughput of `refillRatePerSec` tokens per second globally on `/api/v1`.
 */
export const createTokenBucketLimiter = (options: TokenBucketOptions): RequestHandler => {
  const { bucketCapacity, refillRatePerSec } = options;
  const buckets = new Map<string, TokenBucketState>();

  return (req, res, next): void => {
    if (isRateLimitDisabled()) {
      next();
      return;
    }

    const now = Date.now();
    const ip = getClientIp(req);
    const existing = buckets.get(ip);

    let tokens = bucketCapacity;
    if (existing) {
      const elapsedSec = Math.max(0, (now - existing.lastRefillTime) / 1000);
      tokens = Math.min(bucketCapacity, existing.tokens + elapsedSec * refillRatePerSec);
    }

    res.setHeader('X-RateLimit-Policy', 'token-bucket');
    res.setHeader('X-RateLimit-Limit', String(bucketCapacity));

    if (tokens < 1) {
      buckets.set(ip, { tokens, lastRefillTime: now });
      sendRateLimitExceeded(res, Math.ceil(1 / refillRatePerSec));
      return;
    }

    const remainingTokens = tokens - 1;
    buckets.set(ip, { tokens: remainingTokens, lastRefillTime: now });
    res.setHeader('X-RateLimit-Remaining', String(Math.floor(remainingTokens)));
    next();
  };
};

export const authSlidingWindowLimiter = createSlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'auth',
});

export const bookingSlidingWindowLimiter = createSlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 8,
  keyPrefix: 'booking',
});

export const apiTokenBucketLimiter = createTokenBucketLimiter({
  bucketCapacity: 60,
  refillRatePerSec: 2,
});

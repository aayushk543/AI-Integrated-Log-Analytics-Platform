/**
 * Redis-backed sliding window rate limiter middleware.
 * Uses atomic Redis operations for distributed rate limiting.
 */
import { getRedisClient } from '../config/redis.js';
import { RATE_LIMIT } from '../config/constants.js';

/**
 * Create a rate limiter middleware.
 * @param {Object} options
 * @param {number} [options.windowMs] - Window size in milliseconds
 * @param {number} [options.maxRequests] - Max requests per window
 * @returns {Function} Express middleware
 */
export function createRateLimiter(options = {}) {
  const windowMs = options.windowMs || RATE_LIMIT.WINDOW_MS;
  const maxRequests = options.maxRequests || RATE_LIMIT.MAX_REQUESTS;

  return async (req, res, next) => {
    try {
      const redis = getRedisClient();
      const identifier = req.headers['x-api-key'] || req.ip || 'anonymous';
      const key = `ratelimit:${identifier}`;
      const now = Date.now();
      const windowStart = now - windowMs;

      // Sliding window using sorted set
      const multi = redis.multi();
      multi.zremrangebyscore(key, 0, windowStart);  // Remove expired entries
      multi.zadd(key, now, `${now}:${Math.random()}`);  // Add current request
      multi.zcard(key);  // Count requests in window
      multi.pexpire(key, windowMs);  // Set expiry

      const results = await multi.exec();
      const requestCount = results[2][1]; // zcard result

      // Set rate limit headers
      res.set({
        'X-RateLimit-Limit': maxRequests.toString(),
        'X-RateLimit-Remaining': Math.max(0, maxRequests - requestCount).toString(),
        'X-RateLimit-Reset': new Date(now + windowMs).toISOString(),
      });

      if (requestCount > maxRequests) {
        const retryAfter = Math.ceil(windowMs / 1000);
        res.set('Retry-After', retryAfter.toString());
        return res.status(429).json({
          error: 'Rate limit exceeded',
          retryAfter,
          limit: maxRequests,
          window: `${windowMs / 1000}s`,
        });
      }

      next();
    } catch (err) {
      // If Redis is down, allow the request (fail open)
      console.warn('[RateLimiter] Redis error, allowing request:', err.message);
      next();
    }
  };
}

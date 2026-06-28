/**
 * Backpressure middleware — monitors Bull queue depth and
 * rejects new requests with 503 when the system is overloaded.
 * Uses hysteresis to prevent flapping.
 */
import { getRedisClient } from '../config/redis.js';
import { BACKPRESSURE, QUEUE } from '../config/constants.js';

let backpressureActive = false;
let lastCheck = 0;
let lastQueueDepth = 0;

/**
 * Create backpressure middleware.
 * @param {Object} options
 * @param {number} [options.highWater] - High water mark to start rejecting
 * @param {number} [options.lowWater] - Low water mark to resume accepting
 * @returns {Function} Express middleware
 */
export function createBackpressureMiddleware(options = {}) {
  const highWater = options.highWater || BACKPRESSURE.HIGH_WATER_MARK;
  const lowWater = options.lowWater || BACKPRESSURE.LOW_WATER_MARK;

  return async (req, res, next) => {
    try {
      const now = Date.now();

      // Only check queue depth periodically to avoid Redis overhead
      if (now - lastCheck > BACKPRESSURE.CHECK_INTERVAL_MS) {
        const redis = getRedisClient();
        const queueKey = `bull:${QUEUE.NAME}:wait`;
        const activeKey = `bull:${QUEUE.NAME}:active`;

        const [waitCount, activeCount] = await Promise.all([
          redis.llen(queueKey),
          redis.llen(activeKey),
        ]);

        lastQueueDepth = waitCount + activeCount;
        lastCheck = now;

        // Hysteresis logic
        if (!backpressureActive && lastQueueDepth > highWater) {
          backpressureActive = true;
          console.warn(`[Backpressure] ACTIVE — queue depth ${lastQueueDepth} > high water ${highWater}`);
        } else if (backpressureActive && lastQueueDepth < lowWater) {
          backpressureActive = false;
          console.log(`[Backpressure] CLEARED — queue depth ${lastQueueDepth} < low water ${lowWater}`);
        }
      }

      res.set('X-Backpressure-Status', backpressureActive ? 'active' : 'ok');
      res.set('X-Queue-Depth', lastQueueDepth.toString());

      if (backpressureActive) {
        const retryAfter = Math.ceil((lastQueueDepth / 1000) + 5); // Scale retry with depth
        res.set('Retry-After', retryAfter.toString());
        return res.status(503).json({
          error: 'Service temporarily overloaded',
          queueDepth: lastQueueDepth,
          retryAfter,
          message: 'Backpressure active — please retry with exponential backoff',
        });
      }

      next();
    } catch (err) {
      // If we can't check, allow the request (fail open)
      console.warn('[Backpressure] Check failed, allowing request:', err.message);
      next();
    }
  };
}

/**
 * Get current backpressure status.
 * @returns {{ active: boolean, queueDepth: number }}
 */
export function getBackpressureStatus() {
  return { active: backpressureActive, queueDepth: lastQueueDepth };
}

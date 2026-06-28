/**
 * Log ingestion routes — rate-limited API for single and bulk log submission.
 */
import { Router } from 'express';
import { addToQueue, addBatchToQueue, getQueueStats } from '../pipeline/ingestionQueue.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { createBackpressureMiddleware } from '../middleware/backpressure.js';
import { INGESTION, SEVERITY_LEVELS } from '../config/constants.js';

const router = Router();

// Apply rate limiting and backpressure to all ingestion routes
const rateLimiter = createRateLimiter();
const backpressure = createBackpressureMiddleware();

/**
 * POST /api/logs — ingest a single log entry
 */
router.post('/', rateLimiter, backpressure, async (req, res) => {
  try {
    const logData = req.body;

    if (!logData || !logData.message) {
      return res.status(400).json({
        error: 'Invalid log entry',
        details: 'The "message" field is required',
      });
    }

    if (logData.message.length > INGESTION.MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        error: 'Message too long',
        maxLength: INGESTION.MAX_MESSAGE_LENGTH,
      });
    }

    const job = await addToQueue(logData);
    const stats = await getQueueStats();

    res.status(202).json({
      accepted: 1,
      jobId: job.id,
      queueDepth: stats.total,
    });
  } catch (err) {
    console.error('[Ingestion] Error:', err.message);
    res.status(500).json({ error: 'Failed to queue log entry' });
  }
});

/**
 * POST /api/logs/bulk — ingest up to 1000 log entries at once
 */
router.post('/bulk', rateLimiter, backpressure, async (req, res) => {
  try {
    const logs = req.body;

    if (!Array.isArray(logs)) {
      return res.status(400).json({
        error: 'Request body must be an array of log entries',
      });
    }

    if (logs.length > INGESTION.MAX_BATCH_SIZE) {
      return res.status(400).json({
        error: `Batch size exceeds maximum of ${INGESTION.MAX_BATCH_SIZE}`,
        received: logs.length,
      });
    }

    // Validate each entry has a message
    const valid = [];
    const invalid = [];
    for (let i = 0; i < logs.length; i++) {
      if (logs[i] && logs[i].message) {
        valid.push(logs[i]);
      } else {
        invalid.push(i);
      }
    }

    if (valid.length === 0) {
      return res.status(400).json({
        error: 'No valid log entries in batch',
        invalidIndices: invalid,
      });
    }

    const jobs = await addBatchToQueue(valid);
    const stats = await getQueueStats();

    res.status(202).json({
      accepted: valid.length,
      rejected: invalid.length,
      invalidIndices: invalid.length > 0 ? invalid : undefined,
      queueDepth: stats.total,
    });
  } catch (err) {
    console.error('[Ingestion] Bulk error:', err.message);
    res.status(500).json({ error: 'Failed to queue log entries' });
  }
});

/**
 * GET /api/logs/queue-stats — monitor queue health
 */
router.get('/queue-stats', async (req, res) => {
  try {
    const stats = await getQueueStats();
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get queue stats' });
  }
});

export default router;

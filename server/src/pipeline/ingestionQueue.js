/**
 * Bull queue setup for log ingestion pipeline.
 * Manages job creation, batching, and queue monitoring.
 */
import Bull from 'bull';
import { QUEUE } from '../config/constants.js';

let queue = null;

/**
 * Get or create the ingestion queue.
 * @returns {Bull.Queue}
 */
export function getIngestionQueue() {
  if (queue) return queue;

  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

  queue = new Bull(QUEUE.NAME, redisUrl, {
    defaultJobOptions: {
      removeOnComplete: QUEUE.REMOVE_ON_COMPLETE,
      removeOnFail: QUEUE.REMOVE_ON_FAIL,
      attempts: QUEUE.MAX_RETRIES,
      backoff: {
        type: QUEUE.BACKOFF_TYPE,
        delay: QUEUE.BACKOFF_DELAY,
      },
    },
    settings: {
      stalledInterval: 30000,
      maxStalledCount: 2,
    },
  });

  queue.on('error', (err) => {
    console.error(`[Queue] Error: ${err.message}`);
  });

  queue.on('failed', (job, err) => {
    console.error(`[Queue] Job ${job.id} failed: ${err.message}`);
  });

  queue.on('stalled', (jobId) => {
    console.warn(`[Queue] Job ${jobId} stalled`);
  });

  console.log('[Queue] Ingestion queue initialized');
  return queue;
}

/**
 * Add a single log entry to the processing queue.
 * @param {Object} logData - The log entry data
 * @returns {Promise<Bull.Job>}
 */
export async function addToQueue(logData) {
  const q = getIngestionQueue();
  return q.add('process-log', logData, {
    priority: logData.level === 'ERROR' || logData.level === 'FATAL' ? 1 : 5,
  });
}

/**
 * Add a batch of log entries to the queue.
 * @param {Object[]} logDataArray - Array of log entries
 * @returns {Promise<Bull.Job[]>}
 */
export async function addBatchToQueue(logDataArray) {
  const q = getIngestionQueue();

  const jobs = logDataArray.map((data) => ({
    name: 'process-log',
    data,
    opts: {
      priority: data.level === 'ERROR' || data.level === 'FATAL' ? 1 : 5,
    },
  }));

  return q.addBulk(jobs);
}

/**
 * Get queue statistics for monitoring.
 * @returns {Promise<Object>}
 */
export async function getQueueStats() {
  const q = getIngestionQueue();

  const [waiting, active, completed, failed, delayed] = await Promise.all([
    q.getWaitingCount(),
    q.getActiveCount(),
    q.getCompletedCount(),
    q.getFailedCount(),
    q.getDelayedCount(),
  ]);

  return { waiting, active, completed, failed, delayed, total: waiting + active };
}

/**
 * Gracefully close the queue.
 */
export async function closeQueue() {
  if (queue) {
    await queue.close();
    queue = null;
    console.log('[Queue] Closed gracefully');
  }
}

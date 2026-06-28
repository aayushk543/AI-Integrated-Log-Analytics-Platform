/**
 * Application constants and configuration defaults.
 * All thresholds, limits, and tuning parameters are centralized here.
 */

// ─── Rate Limiting ───────────────────────────────────────────────
export const RATE_LIMIT = {
  WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '1000', 10),
  BURST_MULTIPLIER: 2,
  BURST_WINDOW_MS: 10000,
};

// ─── Backpressure ────────────────────────────────────────────────
export const BACKPRESSURE = {
  HIGH_WATER_MARK: parseInt(process.env.BACKPRESSURE_HIGH_WATER || '50000', 10),
  LOW_WATER_MARK: parseInt(process.env.BACKPRESSURE_LOW_WATER || '10000', 10),
  CHECK_INTERVAL_MS: 1000,
};

// ─── Queue ───────────────────────────────────────────────────────
export const QUEUE = {
  NAME: 'log-ingestion',
  CONCURRENCY: 10,
  MAX_RETRIES: 3,
  BACKOFF_TYPE: 'exponential',
  BACKOFF_DELAY: 2000,
  REMOVE_ON_COMPLETE: 1000,
  REMOVE_ON_FAIL: 5000,
  BATCH_SIZE: 1000,
};

// ─── Anomaly Detection ──────────────────────────────────────────
export const ANOMALY = {
  Z_SCORE_THRESHOLD: 3,
  RATE_SPIKE_MULTIPLIER: 5,
  NOVELTY_DISTANCE_THRESHOLD: 0.8,
  BASELINE_REFRESH_INTERVAL_MS: 5 * 60 * 1000, // 5 minutes
  BASELINE_PERIODS: ['5m', '15m', '1h', '24h'],
  MIN_SAMPLES_FOR_BASELINE: 50,
};

// ─── HNSW Vector Index ──────────────────────────────────────────
export const HNSW = {
  M: 16,                    // Max connections per node per layer
  EF_CONSTRUCTION: 200,     // Search width during construction
  EF_SEARCH: 50,            // Search width during query
  ML: 1 / Math.log(16),     // Level generation factor (1/ln(M))
  MAX_LEVEL: 6,
  COLLECTION_NAME: 'hnsw_index',
};

// ─── Embeddings ─────────────────────────────────────────────────
export const EMBEDDING = {
  MODEL: 'text-embedding-3-small',
  DIMENSIONS: 1536,
  BATCH_SIZE: parseInt(process.env.EMBEDDING_BATCH_SIZE || '100', 10),
  CACHE_MAX_SIZE: 10000,
  RETRY_ATTEMPTS: 3,
  RETRY_BASE_DELAY_MS: 1000,
};

// ─── LLM Explainer ──────────────────────────────────────────────
export const LLM = {
  MODEL: 'gpt-4o-mini',
  RATE_LIMIT: parseInt(process.env.LLM_RATE_LIMIT || '20', 10),
  CACHE_TTL_SECONDS: 3600, // 1 hour
  MAX_CONTEXT_LOGS: 20,
  MAX_TOKENS: 1024,
  TEMPERATURE: 0.3,
};

// ─── MongoDB ────────────────────────────────────────────────────
export const MONGO = {
  POOL_MIN: 5,
  POOL_MAX: 50,
  LOG_TTL_DAYS: parseInt(process.env.LOG_TTL_DAYS || '30', 10),
  TIME_SERIES: {
    TIME_FIELD: 'timestamp',
    META_FIELD: 'metadata',
    GRANULARITY: 'seconds',
  },
};

// ─── Severity Levels ────────────────────────────────────────────
export const SEVERITY_LEVELS = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'];

export const SEVERITY_WEIGHTS = {
  TRACE: 0,
  DEBUG: 1,
  INFO: 2,
  WARN: 3,
  ERROR: 4,
  FATAL: 5,
};

// ─── WebSocket ──────────────────────────────────────────────────
export const WEBSOCKET = {
  STATS_BROADCAST_INTERVAL_MS: 5000,
  MAX_RECENT_LOGS: 100,
  MAX_RECENT_ANOMALIES: 50,
};

// ─── Ingestion ──────────────────────────────────────────────────
export const INGESTION = {
  MAX_BATCH_SIZE: 1000,
  MAX_MESSAGE_LENGTH: 10000,
  REQUIRED_FIELDS: ['message'],
};

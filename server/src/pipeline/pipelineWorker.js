/**
 * Pipeline Worker — processes log entries from the Bull queue
 * through a multi-stage pipeline: validate → embed → detect → explain → store.
 */
import { getIngestionQueue } from './ingestionQueue.js';
import { getEmbeddingService } from '../services/embeddingService.js';
import { getAnomalyDetector } from '../services/anomalyDetector.js';
import { getLLMExplainer } from '../services/llmExplainer.js';
import { getVectorSearchService } from '../services/vectorSearch.js';
import Log from '../models/Log.js';
import Alert from '../models/Alert.js';
import { AlertHistory } from '../models/Alert.js';
import { QUEUE, SEVERITY_LEVELS, ANOMALY } from '../config/constants.js';

let socketServer = null;
let baselineInterval = null;

/**
 * Set the Socket.IO server for real-time event emission.
 * @param {Object} io - Socket.IO server instance
 */
export function setSocketServer(io) {
  socketServer = io;
}

/**
 * Start the pipeline worker.
 */
export function startWorker() {
  const queue = getIngestionQueue();

  queue.process('process-log', QUEUE.CONCURRENCY, async (job) => {
    const logData = job.data;

    try {
      // ── Stage 1: Validate & Normalize ──────────────────────
      const normalized = normalizeLogEntry(logData);
      if (!normalized) {
        throw new Error('Invalid log entry: missing required fields');
      }

      // ── Stage 2: Generate Embedding ────────────────────────
      let embedding = null;
      try {
        const embeddingService = getEmbeddingService();
        embedding = await embeddingService.generateEmbedding(normalized.message);
      } catch (err) {
        console.warn('[Worker] Embedding generation failed:', err.message);
      }

      if (embedding) {
        normalized.embedding = embedding;
      }

      // ── Stage 3: Anomaly Detection ─────────────────────────
      let anomalyResult = { isAnomaly: false, score: 0, type: null };
      try {
        const detector = getAnomalyDetector();
        anomalyResult = await detector.detectAnomalies(normalized);
      } catch (err) {
        console.warn('[Worker] Anomaly detection failed:', err.message);
      }

      // ── Stage 4: LLM Explanation (if anomaly) ──────────────
      if (anomalyResult.isAnomaly && anomalyResult.score > 1.5) {
        try {
          const explainer = getLLMExplainer();

          // Fetch surrounding logs for context
          const surroundingLogs = await Log.find({
            'metadata.source': normalized.metadata.source,
            timestamp: {
              $gte: new Date(normalized.timestamp.getTime() - 60000),
              $lte: new Date(normalized.timestamp.getTime() + 60000),
            },
          })
            .sort({ timestamp: -1 })
            .limit(20)
            .lean();

          const explanation = await explainer.explainAnomaly({
            logEntry: normalized,
            surroundingLogs,
            anomalyType: anomalyResult.type,
            anomalyScore: anomalyResult.score,
            details: anomalyResult.details,
          });

          anomalyResult.explanation = explanation.summary;
          normalized.anomaly = {
            isAnomaly: true,
            score: anomalyResult.score,
            type: anomalyResult.type,
            explanation: explanation.summary,
          };

          // Emit anomaly event via WebSocket
          if (socketServer) {
            socketServer.to('alerts').emit('anomaly-detected', {
              log: normalized,
              anomaly: anomalyResult,
              explanation,
              timestamp: new Date().toISOString(),
            });
          }

          // Check alert rules
          await checkAlertRules(normalized, anomalyResult, explanation);
        } catch (err) {
          console.warn('[Worker] LLM explanation failed:', err.message);
          normalized.anomaly = {
            isAnomaly: true,
            score: anomalyResult.score,
            type: anomalyResult.type,
            explanation: null,
          };
        }
      } else {
        normalized.anomaly = {
          isAnomaly: anomalyResult.isAnomaly,
          score: anomalyResult.score,
          type: anomalyResult.type,
          explanation: null,
        };
      }

      // ── Stage 5: Store in MongoDB ──────────────────────────
      const savedLog = await Log.create(normalized);

      // Add to HNSW index if embedding exists
      if (embedding) {
        try {
          const vectorService = getVectorSearchService();
          if (vectorService.addToIndex) {
            await vectorService.addToIndex(savedLog._id, embedding);
          }
        } catch (err) {
          console.warn('[Worker] Vector index insertion failed:', err.message);
        }
      }

      // Emit new log event via WebSocket
      if (socketServer) {
        socketServer.to('logs').emit('new-log', {
          ...normalized,
          _id: savedLog._id,
          embedding: undefined, // Don't send embedding over WebSocket
        });
      }

      return { id: savedLog._id, anomaly: anomalyResult.isAnomaly };
    } catch (err) {
      console.error('[Worker] Pipeline error:', err.message);
      throw err;
    }
  });

  // Periodic baseline updates
  baselineInterval = setInterval(async () => {
    try {
      const detector = getAnomalyDetector();
      await detector.updateBaseline('_global', '15m');
    } catch (err) {
      console.warn('[Worker] Baseline update failed:', err.message);
    }
  }, ANOMALY.BASELINE_REFRESH_INTERVAL_MS);

  console.log(`[Worker] Started with concurrency=${QUEUE.CONCURRENCY}`);
}

/**
 * Validate and normalize a log entry.
 * @param {Object} data - Raw log data
 * @returns {Object|null} Normalized entry or null if invalid
 */
function normalizeLogEntry(data) {
  if (!data || !data.message) return null;

  return {
    timestamp: data.timestamp ? new Date(data.timestamp) : new Date(),
    metadata: {
      source: data.source || data.metadata?.source || 'unknown',
      service: data.service || data.metadata?.service || 'default',
      host: data.host || data.metadata?.host || 'localhost',
      environment: data.environment || data.metadata?.environment || 'development',
    },
    level: SEVERITY_LEVELS.includes(data.level?.toUpperCase())
      ? data.level.toUpperCase()
      : 'INFO',
    message: data.message.slice(0, 10000),
    structured: data.structured || data.data || {},
    traceId: data.traceId || data.trace_id || null,
    spanId: data.spanId || data.span_id || null,
  };
}

/**
 * Check if any alert rules match the current anomaly.
 */
async function checkAlertRules(logEntry, anomalyResult, explanation) {
  try {
    const alerts = await Alert.find({
      status: 'active',
      'action.enabled': true,
    }).lean();

    for (const alert of alerts) {
      let shouldTrigger = false;

      switch (alert.condition.type) {
        case 'anomaly_score':
          shouldTrigger = anomalyResult.score >= alert.condition.threshold;
          break;
        case 'error_rate':
          shouldTrigger =
            anomalyResult.type === 'error_rate' &&
            anomalyResult.score >= alert.condition.threshold;
          break;
        case 'volume_spike':
          shouldTrigger = anomalyResult.type === 'volume_spike';
          break;
        case 'pattern_match':
          shouldTrigger =
            alert.condition.pattern &&
            logEntry.message.includes(alert.condition.pattern);
          break;
      }

      if (shouldTrigger) {
        // Create alert history entry
        await AlertHistory.create({
          alertId: alert._id,
          alertName: alert.name,
          conditionType: alert.condition.type,
          triggerValue: anomalyResult.score,
          threshold: alert.condition.threshold,
          severity: explanation.severity,
          explanation: explanation.summary,
        });

        // Update alert status
        await Alert.findByIdAndUpdate(alert._id, {
          status: 'triggered',
          lastTriggered: new Date(),
          $inc: { triggerCount: 1 },
        });

        // Emit alert event
        if (socketServer) {
          socketServer.to('alerts').emit('alert-triggered', {
            alert,
            anomaly: anomalyResult,
            explanation,
            timestamp: new Date().toISOString(),
          });
        }

        // Webhook notification
        if (alert.action.type === 'webhook' && alert.action.webhookUrl) {
          fetch(alert.action.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              alert: alert.name,
              severity: explanation.severity,
              summary: explanation.summary,
              timestamp: new Date().toISOString(),
            }),
          }).catch((err) => console.warn('[Worker] Webhook failed:', err.message));
        }
      }
    }
  } catch (err) {
    console.warn('[Worker] Alert rule check failed:', err.message);
  }
}

/**
 * Stop the pipeline worker.
 */
export function stopWorker() {
  if (baselineInterval) {
    clearInterval(baselineInterval);
    baselineInterval = null;
  }
  console.log('[Worker] Stopped');
}

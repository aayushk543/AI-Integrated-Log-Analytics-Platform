/**
 * LLM Explainer Service — generates human-readable explanations
 * for detected anomalies using GPT-4o-mini.
 */
import OpenAI from 'openai';
import crypto from 'crypto';
import { getRedisClient } from '../config/redis.js';
import { LLM } from '../config/constants.js';

export class LLMExplainer {
  constructor() {
    this.client = null;
    this.available = false;
    this.requestCount = 0;
    this.windowStart = Date.now();

    if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your-openai-api-key') {
      this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      this.available = true;
      console.log('[LLMExplainer] Initialized with OpenAI API');
    } else {
      console.warn('[LLMExplainer] No OPENAI_API_KEY — LLM explanations disabled');
    }
  }

  /**
   * Check if we're within rate limits.
   * @returns {boolean}
   */
  _checkRateLimit() {
    const now = Date.now();
    if (now - this.windowStart > 60000) {
      this.requestCount = 0;
      this.windowStart = now;
    }
    return this.requestCount < LLM.RATE_LIMIT;
  }

  /**
   * Generate a cache key for an anomaly context.
   * @param {Object} context
   * @returns {string}
   */
  _getCacheKey(context) {
    const hash = crypto
      .createHash('md5')
      .update(JSON.stringify({
        message: context.logEntry?.message,
        type: context.anomalyType,
        score: Math.round((context.anomalyScore || 0) * 100),
      }))
      .digest('hex');
    return `llm_explanation:${hash}`;
  }

  /**
   * Generate an explanation for a detected anomaly.
   * @param {Object} context
   * @param {Object} context.logEntry - The anomalous log entry
   * @param {Object[]} context.surroundingLogs - Logs before/after the anomaly
   * @param {Object} context.baseline - Current baseline stats
   * @param {string} context.anomalyType - Type of anomaly detected
   * @param {number} context.anomalyScore - Anomaly score
   * @param {Object} context.details - Additional detection details
   * @returns {Promise<{rootCause: string, severity: string, recommendedActions: string[], summary: string}>}
   */
  async explainAnomaly(context) {
    // Check cache first
    try {
      const redis = getRedisClient();
      const cacheKey = this._getCacheKey(context);
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch {
      // Redis not available, continue without cache
    }

    // Graceful degradation
    if (!this.available) {
      return this._generateFallbackExplanation(context);
    }

    // Rate limit check
    if (!this._checkRateLimit()) {
      console.warn('[LLMExplainer] Rate limit reached, using fallback');
      return this._generateFallbackExplanation(context);
    }

    try {
      this.requestCount++;

      const prompt = this._buildPrompt(context);

      const response = await this.client.chat.completions.create({
        model: LLM.MODEL,
        messages: [
          { role: 'system', content: this._getSystemPrompt() },
          { role: 'user', content: prompt },
        ],
        temperature: LLM.TEMPERATURE,
        max_tokens: LLM.MAX_TOKENS,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0].message.content;
      const explanation = JSON.parse(content);

      const result = {
        rootCause: explanation.rootCause || 'Unable to determine root cause',
        severity: explanation.severity || 'warning',
        recommendedActions: explanation.recommendedActions || [],
        summary: explanation.summary || 'Anomaly detected in log stream',
      };

      // Cache the result
      try {
        const redis = getRedisClient();
        await redis.setex(
          this._getCacheKey(context),
          LLM.CACHE_TTL_SECONDS,
          JSON.stringify(result)
        );
      } catch {
        // Cache failure is non-fatal
      }

      return result;
    } catch (err) {
      console.error('[LLMExplainer] API call failed:', err.message);
      return this._generateFallbackExplanation(context);
    }
  }

  /**
   * Build the system prompt for structured anomaly explanation.
   */
  _getSystemPrompt() {
    return `You are an expert SRE / DevOps engineer analyzing log anomalies. 
Given anomaly context (the log entry, surrounding logs, baseline statistics, and detection details), 
provide a structured JSON explanation with these exact fields:

{
  "rootCause": "A clear, concise hypothesis of what caused this anomaly (1-3 sentences)",
  "severity": "critical" | "warning" | "info",
  "recommendedActions": ["Action 1", "Action 2", "Action 3"],
  "summary": "A one-line summary of the anomaly for dashboard display"
}

Be specific and actionable. Reference actual log content and metrics in your analysis.
Severity should be "critical" only for production-impacting issues.`;
  }

  /**
   * Build the user prompt with anomaly context.
   */
  _buildPrompt(context) {
    const parts = ['## Anomaly Detected\n'];

    // The anomalous log entry
    if (context.logEntry) {
      parts.push(`**Log Entry:**`);
      parts.push(`- Level: ${context.logEntry.level}`);
      parts.push(`- Message: ${context.logEntry.message}`);
      parts.push(`- Service: ${context.logEntry.metadata?.service || 'unknown'}`);
      parts.push(`- Source: ${context.logEntry.metadata?.source || 'unknown'}`);
      parts.push(`- Timestamp: ${context.logEntry.timestamp}`);
      if (context.logEntry.structured) {
        parts.push(`- Structured Data: ${JSON.stringify(context.logEntry.structured).slice(0, 500)}`);
      }
      parts.push('');
    }

    // Anomaly detection details
    parts.push(`**Detection:**`);
    parts.push(`- Type: ${context.anomalyType}`);
    parts.push(`- Score: ${context.anomalyScore?.toFixed(2)}`);
    if (context.details) {
      parts.push(`- Details: ${JSON.stringify(context.details)}`);
    }
    parts.push('');

    // Baseline context
    if (context.baseline) {
      parts.push(`**Baseline Stats:**`);
      const m = context.baseline.metrics;
      if (m?.logVolume) {
        parts.push(`- Volume: mean=${m.logVolume.mean?.toFixed(1)}, stddev=${m.logVolume.stddev?.toFixed(1)}`);
      }
      if (m?.errorRate) {
        parts.push(`- Error Rate: mean=${(m.errorRate.mean * 100)?.toFixed(2)}%, P95=${(m.errorRate.p95 * 100)?.toFixed(2)}%`);
      }
      parts.push('');
    }

    // Surrounding logs
    if (context.surroundingLogs?.length) {
      parts.push(`**Surrounding Logs (${context.surroundingLogs.length} entries):**`);
      for (const log of context.surroundingLogs.slice(0, LLM.MAX_CONTEXT_LOGS)) {
        parts.push(`  [${log.level}] ${log.message?.slice(0, 200)}`);
      }
    }

    return parts.join('\n');
  }

  /**
   * Generate a fallback explanation when LLM is unavailable.
   */
  _generateFallbackExplanation(context) {
    const typeDescriptions = {
      volume_spike: 'Sudden increase in log volume detected, suggesting a potential service issue or traffic spike.',
      error_rate: 'Error rate has exceeded normal thresholds, indicating possible service degradation.',
      z_score: 'Log volume deviates significantly from the statistical baseline.',
      novel_pattern: 'A log message pattern was detected that has not been seen before.',
    };

    const typeActions = {
      volume_spike: ['Check recent deployments', 'Monitor resource utilization', 'Review upstream service health'],
      error_rate: ['Check service health endpoints', 'Review recent code changes', 'Examine dependency status'],
      z_score: ['Investigate traffic patterns', 'Check for automated processes', 'Review cron job schedules'],
      novel_pattern: ['Review the new log pattern for errors', 'Check if this corresponds to a new feature', 'Update monitoring filters'],
    };

    const type = context.anomalyType || 'unknown';
    const severity = (context.anomalyScore || 0) > 3 ? 'critical' : (context.anomalyScore || 0) > 1.5 ? 'warning' : 'info';

    return {
      rootCause: typeDescriptions[type] || 'An anomalous pattern was detected in the log stream.',
      severity,
      recommendedActions: typeActions[type] || ['Investigate the anomaly', 'Check system metrics', 'Review recent changes'],
      summary: `${type.replace('_', ' ').toUpperCase()} anomaly (score: ${(context.anomalyScore || 0).toFixed(2)}) in ${context.logEntry?.metadata?.service || 'unknown service'}`,
    };
  }
}

// Singleton
let instance = null;
export function getLLMExplainer() {
  if (!instance) instance = new LLMExplainer();
  return instance;
}

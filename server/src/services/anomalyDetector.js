/**
 * Anomaly Detection Engine — statistical baseline analysis with
 * Z-score, rate spike, error rate, and novel pattern detection.
 */
import Log from '../models/Log.js';
import Baseline from '../models/Baseline.js';
import { ANOMALY, SEVERITY_LEVELS } from '../config/constants.js';
import { getVectorSearchService } from './vectorSearch.js';

export class AnomalyDetector {
  constructor() {
    /** @type {Map<string, Object>} In-memory baseline cache */
    this.baselineCache = new Map();
    this.lastBaselineUpdate = new Map();
  }

  /**
   * Compute and store a rolling statistical baseline for a source.
   * @param {string} source - Source identifier
   * @param {string} period - '5m' | '15m' | '1h' | '24h'
   */
  async updateBaseline(source = '_global', period = '15m') {
    const periodMs = this._periodToMs(period);
    const cutoff = new Date(Date.now() - periodMs);

    const matchFilter = { timestamp: { $gte: cutoff } };
    if (source !== '_global') {
      matchFilter['metadata.source'] = source;
    }

    // Aggregate log stats
    const stats = await Log.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: null,
          totalCount: { $sum: 1 },
          errorCount: {
            $sum: { $cond: [{ $eq: ['$level', 'ERROR'] }, 1, 0] },
          },
          warnCount: {
            $sum: { $cond: [{ $eq: ['$level', 'WARN'] }, 1, 0] },
          },
          levels: { $push: '$level' },
          scores: {
            $push: {
              $cond: [{ $eq: ['$anomaly.isAnomaly', true] }, '$anomaly.score', null],
            },
          },
        },
      },
    ]);

    if (!stats.length || stats[0].totalCount < ANOMALY.MIN_SAMPLES_FOR_BASELINE) {
      return null;
    }

    const data = stats[0];
    const errorRate = data.errorCount / data.totalCount;
    const warnRate = data.warnCount / data.totalCount;

    // Count by level
    const levelCounts = {};
    for (const level of SEVERITY_LEVELS) {
      levelCounts[level] = data.levels.filter((l) => l === level).length;
    }

    // Compute volume in time buckets for stddev
    const bucketStats = await this._computeBucketStats(matchFilter, period);

    const baseline = {
      source,
      period,
      metrics: {
        logVolume: {
          mean: bucketStats.volumeMean,
          stddev: bucketStats.volumeStddev,
          p95: bucketStats.volumeP95,
          p99: bucketStats.volumeP99,
          count: data.totalCount,
        },
        errorRate: {
          mean: errorRate,
          stddev: bucketStats.errorRateStddev || 0.01,
          p95: Math.min(errorRate * 2, 1),
          p99: Math.min(errorRate * 3, 1),
          count: data.errorCount,
        },
        warnRate: {
          mean: warnRate,
          stddev: 0.05,
          p95: Math.min(warnRate * 2, 1),
          p99: Math.min(warnRate * 3, 1),
          count: data.warnCount,
        },
      },
      calculatedAt: new Date(),
      expiresAt: new Date(Date.now() + periodMs * 2),
    };

    // Save to DB and cache
    await Baseline.findOneAndUpdate(
      { source, period },
      baseline,
      { upsert: true, new: true }
    );

    const cacheKey = `${source}:${period}`;
    this.baselineCache.set(cacheKey, baseline);
    this.lastBaselineUpdate.set(cacheKey, Date.now());

    return baseline;
  }

  /**
   * Compute per-bucket volume statistics for standard deviation calculation.
   */
  async _computeBucketStats(matchFilter, period) {
    const bucketMinutes = period === '5m' ? 1 : period === '15m' ? 1 : period === '1h' ? 5 : 15;

    const buckets = await Log.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: {
            $dateTrunc: {
              date: '$timestamp',
              unit: 'minute',
              binSize: bucketMinutes,
            },
          },
          count: { $sum: 1 },
          errorCount: {
            $sum: { $cond: [{ $eq: ['$level', 'ERROR'] }, 1, 0] },
          },
        },
      },
      { $sort: { '_id': 1 } },
    ]);

    if (buckets.length === 0) {
      return { volumeMean: 0, volumeStddev: 1, volumeP95: 0, volumeP99: 0, errorRateStddev: 0.01 };
    }

    const volumes = buckets.map((b) => b.count);
    const errorRates = buckets.map((b) => b.count > 0 ? b.errorCount / b.count : 0);

    const mean = volumes.reduce((a, b) => a + b, 0) / volumes.length;
    const variance = volumes.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / volumes.length;
    const stddev = Math.sqrt(variance) || 1; // Avoid zero stddev

    const sorted = [...volumes].sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)] || mean;
    const p99 = sorted[Math.floor(sorted.length * 0.99)] || mean;

    const errorRateMean = errorRates.reduce((a, b) => a + b, 0) / errorRates.length;
    const errorRateVariance = errorRates.reduce((s, r) => s + Math.pow(r - errorRateMean, 2), 0) / errorRates.length;

    return {
      volumeMean: mean,
      volumeStddev: stddev,
      volumeP95: p95,
      volumeP99: p99,
      errorRateStddev: Math.sqrt(errorRateVariance) || 0.01,
    };
  }

  /**
   * Get cached or fresh baseline for a source.
   * @param {string} source
   * @param {string} period
   */
  async _getBaseline(source = '_global', period = '15m') {
    const cacheKey = `${source}:${period}`;

    // Check if cache is fresh enough
    const lastUpdate = this.lastBaselineUpdate.get(cacheKey) || 0;
    if (Date.now() - lastUpdate < ANOMALY.BASELINE_REFRESH_INTERVAL_MS) {
      const cached = this.baselineCache.get(cacheKey);
      if (cached) return cached;
    }

    // Try DB
    const dbBaseline = await Baseline.findOne({ source, period }).lean();
    if (dbBaseline) {
      this.baselineCache.set(cacheKey, dbBaseline);
      this.lastBaselineUpdate.set(cacheKey, Date.now());
      return dbBaseline;
    }

    // Compute fresh
    return await this.updateBaseline(source, period);
  }

  /**
   * Run all anomaly detection checks on a log entry.
   * @param {Object} logEntry
   * @returns {Promise<{isAnomaly: boolean, score: number, type: string|null, details: Object}>}
   */
  async detectAnomalies(logEntry) {
    const source = logEntry.metadata?.source || '_global';
    const baseline = await this._getBaseline(source, '15m');

    if (!baseline) {
      return { isAnomaly: false, score: 0, type: null, details: {} };
    }

    const results = [];

    // Check 1: Volume spike
    const volumeResult = await this._checkVolumeSpike(source, baseline);
    if (volumeResult) results.push(volumeResult);

    // Check 2: Error rate anomaly
    if (logEntry.level === 'ERROR' || logEntry.level === 'FATAL') {
      const errorResult = await this._checkErrorRate(source, baseline);
      if (errorResult) results.push(errorResult);
    }

    // Check 3: Z-score on recent volume
    const zResult = await this._checkZScore(source, baseline);
    if (zResult) results.push(zResult);

    // Check 4: Novel pattern (if embedding available)
    if (logEntry.embedding && logEntry.embedding.length > 0) {
      const noveltyResult = await this._checkNovelPattern(logEntry.embedding);
      if (noveltyResult) results.push(noveltyResult);
    }

    // Return the highest-scoring anomaly
    if (results.length === 0) {
      return { isAnomaly: false, score: 0, type: null, details: {} };
    }

    results.sort((a, b) => b.score - a.score);
    return results[0];
  }

  /**
   * Check if current ingestion volume is a spike above baseline.
   */
  async _checkVolumeSpike(source, baseline) {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    const filter = { timestamp: { $gte: fiveMinAgo } };
    if (source !== '_global') filter['metadata.source'] = source;

    const currentCount = await Log.countDocuments(filter);
    const baselineMean = baseline.metrics.logVolume.mean || 1;
    const ratio = currentCount / baselineMean;

    if (ratio > ANOMALY.RATE_SPIKE_MULTIPLIER) {
      return {
        isAnomaly: true,
        score: Math.min(ratio / ANOMALY.RATE_SPIKE_MULTIPLIER, 5),
        type: 'volume_spike',
        details: { currentCount, baselineMean, ratio },
      };
    }
    return null;
  }

  /**
   * Check if current error rate exceeds baseline thresholds.
   */
  async _checkErrorRate(source, baseline) {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    const filter = { timestamp: { $gte: fiveMinAgo } };
    if (source !== '_global') filter['metadata.source'] = source;

    const [total, errors] = await Promise.all([
      Log.countDocuments(filter),
      Log.countDocuments({ ...filter, level: { $in: ['ERROR', 'FATAL'] } }),
    ]);

    if (total === 0) return null;

    const currentErrorRate = errors / total;
    const baselineErrorRate = baseline.metrics.errorRate.mean || 0.01;
    const stddev = baseline.metrics.errorRate.stddev || 0.01;
    const zScore = (currentErrorRate - baselineErrorRate) / stddev;

    if (zScore > ANOMALY.Z_SCORE_THRESHOLD) {
      return {
        isAnomaly: true,
        score: zScore,
        type: 'error_rate',
        details: { currentErrorRate, baselineErrorRate, zScore },
      };
    }
    return null;
  }

  /**
   * Z-score check on recent volume against baseline.
   */
  async _checkZScore(source, baseline) {
    const oneMinAgo = new Date(Date.now() - 60 * 1000);
    const filter = { timestamp: { $gte: oneMinAgo } };
    if (source !== '_global') filter['metadata.source'] = source;

    const currentCount = await Log.countDocuments(filter);
    const mean = baseline.metrics.logVolume.mean || 1;
    const stddev = baseline.metrics.logVolume.stddev || 1;
    const zScore = Math.abs((currentCount - mean) / stddev);

    if (zScore > ANOMALY.Z_SCORE_THRESHOLD) {
      return {
        isAnomaly: true,
        score: zScore,
        type: 'z_score',
        details: { currentCount, mean, stddev, zScore },
      };
    }
    return null;
  }

  /**
   * Check if a log's embedding is far from all known patterns.
   */
  async _checkNovelPattern(embedding) {
    try {
      const vectorService = getVectorSearchService();
      const similar = await vectorService.findSimilar(embedding, 1, {});

      if (similar.length === 0) {
        return {
          isAnomaly: true,
          score: 1.0,
          type: 'novel_pattern',
          details: { nearestSimilarity: 0, reason: 'No similar logs found' },
        };
      }

      const nearestSimilarity = similar[0].similarity || 0;
      if (nearestSimilarity < (1 - ANOMALY.NOVELTY_DISTANCE_THRESHOLD)) {
        return {
          isAnomaly: true,
          score: 1 - nearestSimilarity,
          type: 'novel_pattern',
          details: { nearestSimilarity },
        };
      }
    } catch {
      // Vector search not available, skip this check
    }
    return null;
  }

  _periodToMs(period) {
    const map = { '5m': 5 * 60000, '15m': 15 * 60000, '1h': 3600000, '24h': 86400000 };
    return map[period] || 15 * 60000;
  }
}

// Singleton
let instance = null;
export function getAnomalyDetector() {
  if (!instance) instance = new AnomalyDetector();
  return instance;
}

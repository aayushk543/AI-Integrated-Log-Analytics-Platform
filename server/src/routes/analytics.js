/**
 * Analytics routes — time-series aggregations, stats, and anomaly queries.
 */
import { Router } from 'express';
import Log from '../models/Log.js';

const router = Router();

/**
 * GET /api/analytics/volume — log volume over time
 */
router.get('/volume', async (req, res) => {
  try {
    const { interval = '1m', from, to, source } = req.query;

    const match = buildTimeFilter(from, to);
    if (source) match['metadata.source'] = source;

    const bucketMinutes = parseBucketInterval(interval);

    const pipeline = [
      { $match: match },
      {
        $group: {
          _id: {
            bucket: {
              $dateTrunc: { date: '$timestamp', unit: 'minute', binSize: bucketMinutes },
            },
            level: '$level',
          },
          count: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: '$_id.bucket',
          levels: {
            $push: { level: '$_id.level', count: '$count' },
          },
          total: { $sum: '$count' },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          timestamp: '$_id',
          total: 1,
          levels: 1,
          _id: 0,
        },
      },
    ];

    const data = await Log.aggregate(pipeline);

    // Reshape: flatten levels into columns
    const result = data.map((d) => {
      const row = { timestamp: d.timestamp, total: d.total };
      for (const lv of d.levels) {
        row[lv.level] = lv.count;
      }
      return row;
    });

    res.json({ interval, count: result.length, data: result });
  } catch (err) {
    console.error('[Analytics] Volume error:', err.message);
    res.status(500).json({ error: 'Failed to fetch volume data' });
  }
});

/**
 * GET /api/analytics/error-rate — error rate over time
 */
router.get('/error-rate', async (req, res) => {
  try {
    const { interval = '5m', from, to } = req.query;
    const match = buildTimeFilter(from, to);
    const bucketMinutes = parseBucketInterval(interval);

    const pipeline = [
      { $match: match },
      {
        $group: {
          _id: {
            $dateTrunc: { date: '$timestamp', unit: 'minute', binSize: bucketMinutes },
          },
          total: { $sum: 1 },
          errors: {
            $sum: { $cond: [{ $in: ['$level', ['ERROR', 'FATAL']] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          timestamp: '$_id',
          total: 1,
          errors: 1,
          errorRate: {
            $cond: [{ $eq: ['$total', 0] }, 0, { $divide: ['$errors', '$total'] }],
          },
          _id: 0,
        },
      },
    ];

    const data = await Log.aggregate(pipeline);
    res.json({ interval, count: data.length, data });
  } catch (err) {
    console.error('[Analytics] Error rate error:', err.message);
    res.status(500).json({ error: 'Failed to fetch error rate' });
  }
});

/**
 * GET /api/analytics/severity-distribution — count by severity level
 */
router.get('/severity-distribution', async (req, res) => {
  try {
    const { from, to, source } = req.query;
    const match = buildTimeFilter(from, to);
    if (source) match['metadata.source'] = source;

    const pipeline = [
      { $match: match },
      {
        $group: {
          _id: '$level',
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      {
        $project: {
          level: '$_id',
          count: 1,
          _id: 0,
        },
      },
    ];

    const data = await Log.aggregate(pipeline);
    const total = data.reduce((sum, d) => sum + d.count, 0);

    res.json({
      total,
      distribution: data.map((d) => ({
        ...d,
        percentage: total > 0 ? Math.round((d.count / total) * 10000) / 100 : 0,
      })),
    });
  } catch (err) {
    console.error('[Analytics] Distribution error:', err.message);
    res.status(500).json({ error: 'Failed to fetch distribution' });
  }
});

/**
 * GET /api/analytics/anomalies — list detected anomalies
 */
router.get('/anomalies', async (req, res) => {
  try {
    const { from, to, page = 1, limit = 20, type } = req.query;
    const match = buildTimeFilter(from, to);
    match['anomaly.isAnomaly'] = true;
    if (type) match['anomaly.type'] = type;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const limitNum = Math.min(parseInt(limit), 100);

    const [anomalies, total] = await Promise.all([
      Log.find(match)
        .sort({ 'anomaly.score': -1, timestamp: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Log.countDocuments(match),
    ]);

    res.json({
      anomalies,
      pagination: {
        page: parseInt(page),
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error('[Analytics] Anomalies error:', err.message);
    res.status(500).json({ error: 'Failed to fetch anomalies' });
  }
});

/**
 * GET /api/analytics/stats — current KPI statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const now = new Date();
    const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneMinAgo = new Date(now.getTime() - 60 * 1000);

    const [
      totalLogs,
      recentTotal,
      recentErrors,
      anomalyCount,
      ingestionLastMin,
      hourlyTotal,
      hourlyErrors,
    ] = await Promise.all([
      Log.estimatedDocumentCount(),
      Log.countDocuments({ timestamp: { $gte: fiveMinAgo } }),
      Log.countDocuments({ timestamp: { $gte: fiveMinAgo }, level: { $in: ['ERROR', 'FATAL'] } }),
      Log.countDocuments({ timestamp: { $gte: oneHourAgo }, 'anomaly.isAnomaly': true }),
      Log.countDocuments({ timestamp: { $gte: oneMinAgo } }),
      Log.countDocuments({ timestamp: { $gte: oneHourAgo } }),
      Log.countDocuments({ timestamp: { $gte: oneHourAgo }, level: { $in: ['ERROR', 'FATAL'] } }),
    ]);

    res.json({
      totalLogs,
      errorRate: recentTotal > 0 ? Math.round((recentErrors / recentTotal) * 10000) / 100 : 0,
      anomalyCount,
      ingestionRate: Math.round(ingestionLastMin / 60), // logs/sec
      recentTotal,
      recentErrors,
      hourlyErrorRate: hourlyTotal > 0 ? Math.round((hourlyErrors / hourlyTotal) * 10000) / 100 : 0,
      timestamp: now.toISOString(),
    });
  } catch (err) {
    console.error('[Analytics] Stats error:', err.message);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// ─── Helpers ──────────────────────────────────────────────────

function buildTimeFilter(from, to) {
  const match = {};
  if (from || to) {
    match.timestamp = {};
    if (from) match.timestamp.$gte = new Date(from);
    if (to) match.timestamp.$lte = new Date(to);
  } else {
    // Default: last 24 hours
    match.timestamp = { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) };
  }
  return match;
}

function parseBucketInterval(interval) {
  const map = { '1m': 1, '5m': 5, '15m': 15, '1h': 60, '6h': 360, '24h': 1440 };
  return map[interval] || 1;
}

export default router;

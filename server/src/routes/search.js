/**
 * Search routes — semantic vector search and full-text log search.
 */
import { Router } from 'express';
import { getVectorSearchService } from '../services/vectorSearch.js';
import { getEmbeddingService } from '../services/embeddingService.js';
import Log from '../models/Log.js';

const router = Router();

/**
 * POST /api/search/semantic — AI-powered semantic log search
 */
router.post('/semantic', async (req, res) => {
  try {
    const { query, k = 10, timeRange, level, source } = req.body;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'Query string is required' });
    }

    const filter = {};
    if (timeRange) filter.timeRange = timeRange;
    if (level) filter.level = level;
    if (source) filter.source = source;

    const vectorService = getVectorSearchService();
    const results = await vectorService.semanticSearch(query, Math.min(k, 50), filter);

    res.json({
      query,
      count: results.length,
      results: results.map((r) => ({
        _id: r._id,
        timestamp: r.timestamp,
        level: r.level,
        message: r.message,
        metadata: r.metadata,
        similarity: r.similarity ? Math.round(r.similarity * 100) / 100 : null,
        anomaly: r.anomaly,
        structured: r.structured,
      })),
    });
  } catch (err) {
    console.error('[Search] Semantic search error:', err.message);
    res.status(500).json({ error: 'Semantic search failed' });
  }
});

/**
 * POST /api/search/similar — find logs similar to a given log
 */
router.post('/similar', async (req, res) => {
  try {
    const { logId, k = 10 } = req.body;

    if (!logId) {
      return res.status(400).json({ error: 'logId is required' });
    }

    // Fetch the source log with its embedding
    const sourceLog = await Log.findById(logId).select('+embedding').lean();
    if (!sourceLog) {
      return res.status(404).json({ error: 'Log entry not found' });
    }

    let results = [];

    if (sourceLog.embedding && sourceLog.embedding.length > 0) {
      const vectorService = getVectorSearchService();
      results = await vectorService.findSimilar(sourceLog.embedding, k + 1, {});
      // Remove the source log itself from results
      results = results.filter((r) => r._id.toString() !== logId);
    } else {
      // Fallback: use the embedding service to generate an embedding from the message
      const embeddingService = getEmbeddingService();
      const embedding = await embeddingService.generateEmbedding(sourceLog.message);
      if (embedding) {
        const vectorService = getVectorSearchService();
        results = await vectorService.findSimilar(embedding, k + 1, {});
        results = results.filter((r) => r._id.toString() !== logId);
      }
    }

    res.json({
      sourceLog: {
        _id: sourceLog._id,
        timestamp: sourceLog.timestamp,
        level: sourceLog.level,
        message: sourceLog.message,
        metadata: sourceLog.metadata,
      },
      count: results.length,
      results: results.slice(0, k),
    });
  } catch (err) {
    console.error('[Search] Similar search error:', err.message);
    res.status(500).json({ error: 'Similar search failed' });
  }
});

/**
 * GET /api/search/text — traditional text search with filters
 */
router.get('/text', async (req, res) => {
  try {
    const {
      q,
      level,
      source,
      service,
      from,
      to,
      page = 1,
      limit = 50,
    } = req.query;

    const filter = {};

    if (q) {
      filter.$text = { $search: q };
    }
    if (level) {
      filter.level = Array.isArray(level) ? { $in: level } : level.toUpperCase();
    }
    if (source) {
      filter['metadata.source'] = source;
    }
    if (service) {
      filter['metadata.service'] = service;
    }
    if (from || to) {
      filter.timestamp = {};
      if (from) filter.timestamp.$gte = new Date(from);
      if (to) filter.timestamp.$lte = new Date(to);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const limitNum = Math.min(parseInt(limit), 200);

    const [logs, total] = await Promise.all([
      Log.find(filter)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Log.countDocuments(filter),
    ]);

    res.json({
      logs,
      pagination: {
        page: parseInt(page),
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error('[Search] Text search error:', err.message);
    res.status(500).json({ error: 'Text search failed' });
  }
});

export default router;

/**
 * Vector Search Service — strategy pattern supporting both
 * MongoDB Atlas Vector Search and the hand-rolled HNSW index.
 */
import { HNSWIndex } from '../vector/hnswIndex.js';
import { getEmbeddingService } from './embeddingService.js';
import Log from '../models/Log.js';
import mongoose from 'mongoose';

/**
 * Atlas Vector Search implementation.
 * Uses MongoDB's native $vectorSearch aggregation stage.
 */
class AtlasVectorSearch {
  constructor() {
    this.name = 'atlas';
  }

  /**
   * Find similar logs by embedding vector.
   * @param {number[]} embedding - Query embedding
   * @param {number} k - Number of results
   * @param {Object} filter - Optional filters
   * @returns {Promise<Array>}
   */
  async findSimilar(embedding, k = 10, filter = {}) {
    const pipeline = [
      {
        $vectorSearch: {
          index: 'log_embeddings',
          path: 'embedding',
          queryVector: embedding,
          numCandidates: k * 10,
          limit: k,
          filter: this._buildFilter(filter),
        },
      },
      {
        $addFields: {
          similarity: { $meta: 'vectorSearchScore' },
        },
      },
      {
        $project: {
          embedding: 0,
        },
      },
    ];

    return await Log.aggregate(pipeline);
  }

  /**
   * Semantic search: convert text query to embedding, then vector search.
   */
  async semanticSearch(query, k = 10, filter = {}) {
    const embeddingService = getEmbeddingService();
    const embedding = await embeddingService.generateEmbedding(query);
    if (!embedding) return [];
    return this.findSimilar(embedding, k, filter);
  }

  _buildFilter(filter) {
    const mongoFilter = {};
    if (filter.timeRange) {
      mongoFilter.timestamp = {
        $gte: new Date(filter.timeRange.from),
        $lte: new Date(filter.timeRange.to),
      };
    }
    if (filter.level) mongoFilter.level = filter.level;
    if (filter.source) mongoFilter['metadata.source'] = filter.source;
    return Object.keys(mongoFilter).length > 0 ? mongoFilter : undefined;
  }
}

/**
 * HNSW Vector Search implementation.
 * Uses the hand-rolled HNSW index with post-filtering.
 */
class HNSWVectorSearch {
  constructor() {
    this.name = 'hnsw';
    this.index = null;
    this._initialized = false;
  }

  /**
   * Initialize or load the HNSW index from MongoDB.
   */
  async _ensureIndex() {
    if (this._initialized) return;

    this.index = await HNSWIndex.load();
    if (!this.index) {
      this.index = new HNSWIndex();
      console.log('[VectorSearch] Created new HNSW index');
    }
    this._initialized = true;
  }

  /**
   * Add a log entry's embedding to the HNSW index.
   * @param {string} logId - MongoDB document ID
   * @param {number[]} embedding
   */
  async addToIndex(logId, embedding) {
    await this._ensureIndex();
    this.index.insert(logId.toString(), embedding);

    // Periodic save (every 1000 inserts)
    if (this.index.size() % 1000 === 0) {
      await this.index.save();
    }
  }

  /**
   * Find similar logs by embedding vector.
   */
  async findSimilar(embedding, k = 10, filter = {}) {
    await this._ensureIndex();

    // Search for more candidates than needed for post-filtering
    const candidates = this.index.search(embedding, k * 3);
    if (candidates.length === 0) return [];

    // Fetch actual log documents
    const candidateIds = candidates.map((c) => {
      try {
        return new mongoose.Types.ObjectId(c.id);
      } catch {
        return null;
      }
    }).filter(Boolean);

    const matchFilter = { _id: { $in: candidateIds } };

    // Apply post-filters
    if (filter.timeRange) {
      matchFilter.timestamp = {
        $gte: new Date(filter.timeRange.from),
        $lte: new Date(filter.timeRange.to),
      };
    }
    if (filter.level) matchFilter.level = filter.level;
    if (filter.source) matchFilter['metadata.source'] = filter.source;

    const logs = await Log.find(matchFilter)
      .select('-embedding')
      .lean();

    // Attach similarity scores and sort
    const similarityMap = new Map(candidates.map((c) => [c.id, c.similarity]));
    const results = logs.map((log) => ({
      ...log,
      similarity: similarityMap.get(log._id.toString()) || 0,
    }));

    results.sort((a, b) => b.similarity - a.similarity);
    return results.slice(0, k);
  }

  /**
   * Semantic search: convert text query to embedding, then HNSW search.
   */
  async semanticSearch(query, k = 10, filter = {}) {
    const embeddingService = getEmbeddingService();
    const embedding = await embeddingService.generateEmbedding(query);
    if (!embedding) return [];
    return this.findSimilar(embedding, k, filter);
  }

  /**
   * Get index statistics.
   */
  getStats() {
    return {
      size: this.index ? this.index.size() : 0,
      initialized: this._initialized,
    };
  }

  /**
   * Force save the index to MongoDB.
   */
  async save() {
    if (this.index && this.index.size() > 0) {
      await this.index.save();
    }
  }
}

/**
 * Factory function to create the appropriate vector search service.
 * @param {'atlas'|'hnsw'} [mode] - Override mode from env
 * @returns {AtlasVectorSearch|HNSWVectorSearch}
 */
export function createVectorSearchService(mode) {
  const searchMode = mode || process.env.VECTOR_SEARCH_MODE || 'hnsw';

  if (searchMode === 'atlas') {
    console.log('[VectorSearch] Using Atlas Vector Search');
    return new AtlasVectorSearch();
  }

  console.log('[VectorSearch] Using hand-rolled HNSW index');
  return new HNSWVectorSearch();
}

// Singleton
let instance = null;
export function getVectorSearchService() {
  if (!instance) instance = createVectorSearchService();
  return instance;
}

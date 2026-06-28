/**
 * Embedding Service — generates vector embeddings using OpenAI's
 * text-embedding-3-small model with batching, caching, and graceful degradation.
 */
import OpenAI from 'openai';
import crypto from 'crypto';
import { EMBEDDING } from '../config/constants.js';

export class EmbeddingService {
  constructor() {
    this.client = null;
    this.cache = new Map();
    this.cacheOrder = []; // LRU tracking
    this.available = false;

    if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your-openai-api-key') {
      this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      this.available = true;
      console.log('[EmbeddingService] Initialized with OpenAI API');
    } else {
      console.warn('[EmbeddingService] No OPENAI_API_KEY — embeddings disabled');
    }
  }

  /**
   * Generate a hash key for cache lookup.
   * @param {string} text
   * @returns {string}
   */
  _hashText(text) {
    return crypto.createHash('md5').update(text).digest('hex');
  }

  /**
   * Add to LRU cache, evicting oldest if over capacity.
   * @param {string} key
   * @param {number[]} embedding
   */
  _addToCache(key, embedding) {
    if (this.cache.size >= EMBEDDING.CACHE_MAX_SIZE) {
      const oldest = this.cacheOrder.shift();
      this.cache.delete(oldest);
    }
    this.cache.set(key, embedding);
    this.cacheOrder.push(key);
  }

  /**
   * Generate embedding for a single text string.
   * @param {string} text
   * @returns {Promise<number[]|null>} 1536-dim vector or null if unavailable
   */
  async generateEmbedding(text) {
    if (!this.available || !text) return null;

    const cacheKey = this._hashText(text);
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    for (let attempt = 0; attempt < EMBEDDING.RETRY_ATTEMPTS; attempt++) {
      try {
        const response = await this.client.embeddings.create({
          model: EMBEDDING.MODEL,
          input: text.slice(0, 8000), // OpenAI token limit safety
        });

        const embedding = response.data[0].embedding;
        this._addToCache(cacheKey, embedding);
        return embedding;
      } catch (err) {
        if (attempt === EMBEDDING.RETRY_ATTEMPTS - 1) {
          console.error('[EmbeddingService] Failed after retries:', err.message);
          return null;
        }
        const delay = EMBEDDING.RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }

    return null;
  }

  /**
   * Generate embeddings for a batch of texts.
   * Automatically chunks into batches of EMBEDDING.BATCH_SIZE.
   * @param {string[]} texts
   * @returns {Promise<(number[]|null)[]>}
   */
  async generateBatchEmbeddings(texts) {
    if (!this.available || !texts.length) {
      return texts.map(() => null);
    }

    const results = new Array(texts.length).fill(null);
    const uncachedIndices = [];
    const uncachedTexts = [];

    // Check cache first
    for (let i = 0; i < texts.length; i++) {
      const key = this._hashText(texts[i]);
      if (this.cache.has(key)) {
        results[i] = this.cache.get(key);
      } else {
        uncachedIndices.push(i);
        uncachedTexts.push(texts[i].slice(0, 8000));
      }
    }

    // Batch uncached texts
    for (let batch = 0; batch < uncachedTexts.length; batch += EMBEDDING.BATCH_SIZE) {
      const batchTexts = uncachedTexts.slice(batch, batch + EMBEDDING.BATCH_SIZE);
      const batchIndices = uncachedIndices.slice(batch, batch + EMBEDDING.BATCH_SIZE);

      for (let attempt = 0; attempt < EMBEDDING.RETRY_ATTEMPTS; attempt++) {
        try {
          const response = await this.client.embeddings.create({
            model: EMBEDDING.MODEL,
            input: batchTexts,
          });

          for (let j = 0; j < response.data.length; j++) {
            const embedding = response.data[j].embedding;
            const originalIndex = batchIndices[j];
            results[originalIndex] = embedding;
            this._addToCache(this._hashText(texts[originalIndex]), embedding);
          }
          break; // Success, exit retry loop
        } catch (err) {
          if (attempt === EMBEDDING.RETRY_ATTEMPTS - 1) {
            console.error('[EmbeddingService] Batch failed after retries:', err.message);
          } else {
            const delay = EMBEDDING.RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
            await new Promise((r) => setTimeout(r, delay));
          }
        }
      }
    }

    return results;
  }

  /**
   * Get cache statistics.
   * @returns {{ size: number, maxSize: number, hitRate: string }}
   */
  getStats() {
    return {
      size: this.cache.size,
      maxSize: EMBEDDING.CACHE_MAX_SIZE,
      available: this.available,
    };
  }
}

// Singleton instance
let instance = null;
export function getEmbeddingService() {
  if (!instance) instance = new EmbeddingService();
  return instance;
}

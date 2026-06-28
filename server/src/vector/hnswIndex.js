/**
 * Hand-rolled Hierarchical Navigable Small World (HNSW) index
 * for approximate nearest neighbor search using cosine similarity.
 *
 * This is the core differentiator of the platform — a from-scratch
 * implementation of the HNSW algorithm described in:
 *   Malkov & Yashunin, "Efficient and robust approximate nearest
 *   neighbor search using Hierarchical Navigable Small World graphs" (2018)
 *
 * Features:
 *   - Multi-layer navigable graph with exponential decay level assignment
 *   - Cosine similarity distance metric
 *   - Configurable M (max connections), efConstruction, efSearch
 *   - Serialization to/from MongoDB for persistence
 *   - Incremental insertion (no full rebuild needed)
 */
import mongoose from 'mongoose';
import { HNSW } from '../config/constants.js';

/**
 * @typedef {Object} HNSWNode
 * @property {string} id - Unique node identifier
 * @property {number[]} vector - The embedding vector
 * @property {Map<number, Set<string>>} neighbors - layer → set of neighbor IDs
 * @property {number} level - Max layer this node exists on
 */

export class HNSWIndex {
  /**
   * @param {Object} options
   * @param {number} [options.M=16] - Max connections per node per layer
   * @param {number} [options.efConstruction=200] - Search width during build
   * @param {number} [options.efSearch=50] - Search width during query
   * @param {number} [options.dimensions=1536] - Vector dimensions
   */
  constructor(options = {}) {
    this.M = options.M || HNSW.M;
    this.efConstruction = options.efConstruction || HNSW.EF_CONSTRUCTION;
    this.efSearch = options.efSearch || HNSW.EF_SEARCH;
    this.dimensions = options.dimensions || 1536;
    this.ml = 1 / Math.log(this.M);

    /** @type {Map<string, HNSWNode>} */
    this.nodes = new Map();

    /** @type {string|null} Entry point node ID */
    this.entryPoint = null;

    /** @type {number} Current max level in the graph */
    this.maxLevel = -1;

    this._insertCount = 0;
  }

  /**
   * Compute cosine similarity between two vectors.
   * Returns value in [0, 1] where 1 = identical direction.
   * @param {number[]} a
   * @param {number[]} b
   * @returns {number}
   */
  _cosineSimilarity(a, b) {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    if (denom === 0) return 0;
    return dotProduct / denom;
  }

  /**
   * Cosine distance = 1 - cosine similarity. Lower = more similar.
   * @param {number[]} a
   * @param {number[]} b
   * @returns {number}
   */
  _cosineDistance(a, b) {
    return 1 - this._cosineSimilarity(a, b);
  }

  /**
   * Randomly select a level for a new node using exponential decay.
   * @returns {number}
   */
  _selectLayer() {
    const r = -Math.log(Math.random()) * this.ml;
    return Math.min(Math.floor(r), HNSW.MAX_LEVEL);
  }

  /**
   * Greedy search on a single layer to find the nearest node.
   * Used for upper layers during insertion to find entry point
   * for the next lower layer.
   * @param {number[]} query - Query vector
   * @param {string} entryId - Starting node ID
   * @param {number} layer - Layer to search on
   * @returns {string} Nearest node ID on this layer
   */
  _searchLayerGreedy(query, entryId, layer) {
    let currentId = entryId;
    let currentDist = this._cosineDistance(query, this.nodes.get(currentId).vector);

    let changed = true;
    while (changed) {
      changed = false;
      const node = this.nodes.get(currentId);
      const neighbors = node.neighbors.get(layer);
      if (!neighbors) continue;

      for (const neighborId of neighbors) {
        const neighbor = this.nodes.get(neighborId);
        if (!neighbor) continue;

        const dist = this._cosineDistance(query, neighbor.vector);
        if (dist < currentDist) {
          currentDist = dist;
          currentId = neighborId;
          changed = true;
        }
      }
    }

    return currentId;
  }

  /**
   * Search a layer to find ef closest elements.
   * Uses a priority-queue-like approach with two sorted sets:
   *   - candidates: elements to explore (min-heap by distance)
   *   - results: current best elements (max-heap by distance)
   *
   * @param {number[]} query
   * @param {string[]} entryPoints - Starting node IDs
   * @param {number} ef - Number of candidates to track
   * @param {number} layer
   * @returns {Array<{id: string, distance: number}>} Sorted nearest neighbors
   */
  _searchLayer(query, entryPoints, ef, layer) {
    const visited = new Set(entryPoints);
    const candidates = []; // [{id, distance}], sorted ascending by distance
    const results = [];    // [{id, distance}], sorted ascending by distance

    for (const epId of entryPoints) {
      const node = this.nodes.get(epId);
      if (!node) continue;
      const dist = this._cosineDistance(query, node.vector);
      candidates.push({ id: epId, distance: dist });
      results.push({ id: epId, distance: dist });
    }

    candidates.sort((a, b) => a.distance - b.distance);
    results.sort((a, b) => a.distance - b.distance);

    while (candidates.length > 0) {
      const nearest = candidates.shift(); // Get closest candidate
      const furthestResult = results[results.length - 1];

      // If closest candidate is further than worst result, stop
      if (nearest.distance > furthestResult.distance) break;

      const node = this.nodes.get(nearest.id);
      if (!node) continue;
      const neighbors = node.neighbors.get(layer);
      if (!neighbors) continue;

      for (const neighborId of neighbors) {
        if (visited.has(neighborId)) continue;
        visited.add(neighborId);

        const neighbor = this.nodes.get(neighborId);
        if (!neighbor) continue;

        const dist = this._cosineDistance(query, neighbor.vector);
        const worstResult = results[results.length - 1];

        if (dist < worstResult.distance || results.length < ef) {
          candidates.push({ id: neighborId, distance: dist });
          candidates.sort((a, b) => a.distance - b.distance);

          results.push({ id: neighborId, distance: dist });
          results.sort((a, b) => a.distance - b.distance);

          if (results.length > ef) {
            results.pop(); // Remove furthest
          }
        }
      }
    }

    return results;
  }

  /**
   * Select the best M neighbors from candidates using a simple heuristic.
   * Keeps the closest M nodes to maintain graph quality.
   * @param {Array<{id: string, distance: number}>} candidates
   * @param {number} M - Max neighbors
   * @returns {string[]} Selected neighbor IDs
   */
  _selectNeighbors(candidates, M) {
    candidates.sort((a, b) => a.distance - b.distance);
    return candidates.slice(0, M).map((c) => c.id);
  }

  /**
   * Insert a vector into the index.
   * @param {string} id - Unique ID for this vector
   * @param {number[]} vector - The embedding vector
   * @returns {void}
   */
  insert(id, vector) {
    if (this.nodes.has(id)) return; // Already exists

    const nodeLevel = this._selectLayer();

    /** @type {HNSWNode} */
    const newNode = {
      id,
      vector,
      neighbors: new Map(),
      level: nodeLevel,
    };

    // Initialize empty neighbor sets for each layer
    for (let l = 0; l <= nodeLevel; l++) {
      newNode.neighbors.set(l, new Set());
    }

    this.nodes.set(id, newNode);
    this._insertCount++;

    // First node — set as entry point
    if (this.entryPoint === null) {
      this.entryPoint = id;
      this.maxLevel = nodeLevel;
      return;
    }

    let currentEntryId = this.entryPoint;

    // Phase 1: Greedy traverse from top to nodeLevel+1
    for (let level = this.maxLevel; level > nodeLevel; level--) {
      currentEntryId = this._searchLayerGreedy(vector, currentEntryId, level);
    }

    // Phase 2: Insert at each layer from nodeLevel down to 0
    for (let level = Math.min(nodeLevel, this.maxLevel); level >= 0; level--) {
      const maxConnections = level === 0 ? this.M * 2 : this.M;
      const neighbors = this._searchLayer(vector, [currentEntryId], this.efConstruction, level);
      const selectedIds = this._selectNeighbors(neighbors, maxConnections);

      // Connect new node to selected neighbors
      for (const neighborId of selectedIds) {
        newNode.neighbors.get(level).add(neighborId);

        const neighbor = this.nodes.get(neighborId);
        if (!neighbor) continue;

        if (!neighbor.neighbors.has(level)) {
          neighbor.neighbors.set(level, new Set());
        }
        neighbor.neighbors.get(level).add(id);

        // Prune neighbor if over capacity
        if (neighbor.neighbors.get(level).size > maxConnections) {
          const neighborCandidates = [];
          for (const nId of neighbor.neighbors.get(level)) {
            if (nId === neighborId) continue;
            const n = this.nodes.get(nId);
            if (n) {
              neighborCandidates.push({
                id: nId,
                distance: this._cosineDistance(neighbor.vector, n.vector),
              });
            }
          }
          const pruned = this._selectNeighbors(neighborCandidates, maxConnections);
          neighbor.neighbors.set(level, new Set(pruned));
        }
      }

      if (neighbors.length > 0) {
        currentEntryId = neighbors[0].id;
      }
    }

    // Update entry point if new node has higher level
    if (nodeLevel > this.maxLevel) {
      this.entryPoint = id;
      this.maxLevel = nodeLevel;
    }
  }

  /**
   * Search for k nearest neighbors to a query vector.
   * @param {number[]} queryVector
   * @param {number} k - Number of results
   * @returns {Array<{id: string, distance: number, similarity: number}>}
   */
  search(queryVector, k = 10) {
    if (!this.entryPoint || this.nodes.size === 0) return [];

    let currentEntryId = this.entryPoint;

    // Traverse upper layers greedily
    for (let level = this.maxLevel; level > 0; level--) {
      currentEntryId = this._searchLayerGreedy(queryVector, currentEntryId, level);
    }

    // Search layer 0 with efSearch
    const ef = Math.max(this.efSearch, k);
    const results = this._searchLayer(queryVector, [currentEntryId], ef, 0);

    return results.slice(0, k).map((r) => ({
      id: r.id,
      distance: r.distance,
      similarity: 1 - r.distance,
    }));
  }

  /**
   * Delete a node from the index.
   * @param {string} id
   * @returns {boolean} Whether the node was found and deleted
   */
  delete(id) {
    const node = this.nodes.get(id);
    if (!node) return false;

    // Remove references from all neighbors
    for (const [level, neighbors] of node.neighbors) {
      for (const neighborId of neighbors) {
        const neighbor = this.nodes.get(neighborId);
        if (neighbor && neighbor.neighbors.has(level)) {
          neighbor.neighbors.get(level).delete(id);
        }
      }
    }

    this.nodes.delete(id);

    // Update entry point if we deleted it
    if (this.entryPoint === id) {
      if (this.nodes.size === 0) {
        this.entryPoint = null;
        this.maxLevel = -1;
      } else {
        // Pick a new entry point (node with highest level)
        let bestId = null;
        let bestLevel = -1;
        for (const [nId, n] of this.nodes) {
          if (n.level > bestLevel) {
            bestLevel = n.level;
            bestId = nId;
          }
        }
        this.entryPoint = bestId;
        this.maxLevel = bestLevel;
      }
    }

    return true;
  }

  /**
   * Get the number of nodes in the index.
   * @returns {number}
   */
  size() {
    return this.nodes.size;
  }

  /**
   * Serialize the index to a JSON-compatible object for persistence.
   * @returns {Object}
   */
  serialize() {
    const nodesArray = [];
    for (const [id, node] of this.nodes) {
      const neighborsObj = {};
      for (const [level, neighbors] of node.neighbors) {
        neighborsObj[level] = Array.from(neighbors);
      }
      nodesArray.push({
        id: node.id,
        vector: node.vector,
        level: node.level,
        neighbors: neighborsObj,
      });
    }

    return {
      M: this.M,
      efConstruction: this.efConstruction,
      efSearch: this.efSearch,
      dimensions: this.dimensions,
      entryPoint: this.entryPoint,
      maxLevel: this.maxLevel,
      insertCount: this._insertCount,
      nodes: nodesArray,
    };
  }

  /**
   * Deserialize from a JSON object.
   * @param {Object} data
   * @returns {HNSWIndex}
   */
  static deserialize(data) {
    const index = new HNSWIndex({
      M: data.M,
      efConstruction: data.efConstruction,
      efSearch: data.efSearch,
      dimensions: data.dimensions,
    });

    index.entryPoint = data.entryPoint;
    index.maxLevel = data.maxLevel;
    index._insertCount = data.insertCount || 0;

    for (const nodeData of data.nodes) {
      const neighbors = new Map();
      for (const [level, neighborIds] of Object.entries(nodeData.neighbors)) {
        neighbors.set(parseInt(level), new Set(neighborIds));
      }

      index.nodes.set(nodeData.id, {
        id: nodeData.id,
        vector: nodeData.vector,
        level: nodeData.level,
        neighbors,
      });
    }

    return index;
  }

  /**
   * Save the index to MongoDB.
   * Splits large indexes into chunks to stay under the 16MB document limit.
   * @returns {Promise<void>}
   */
  async save() {
    const db = mongoose.connection.db;
    const collection = db.collection(HNSW.COLLECTION_NAME);

    const serialized = this.serialize();

    // Store metadata separately from node data
    const { nodes, ...metadata } = serialized;

    await collection.deleteMany({}); // Clear old index

    // Store metadata
    await collection.insertOne({ _type: 'metadata', ...metadata, nodeCount: nodes.length });

    // Store nodes in chunks of 500 to avoid document size limits
    const CHUNK_SIZE = 500;
    for (let i = 0; i < nodes.length; i += CHUNK_SIZE) {
      const chunk = nodes.slice(i, i + CHUNK_SIZE);
      await collection.insertOne({
        _type: 'nodes',
        chunkIndex: Math.floor(i / CHUNK_SIZE),
        nodes: chunk,
      });
    }

    console.log(`[HNSW] Saved index with ${nodes.length} nodes to MongoDB`);
  }

  /**
   * Load the index from MongoDB.
   * @returns {Promise<HNSWIndex|null>}
   */
  static async load() {
    try {
      const db = mongoose.connection.db;
      const collection = db.collection(HNSW.COLLECTION_NAME);

      const metadata = await collection.findOne({ _type: 'metadata' });
      if (!metadata) return null;

      const nodeChunks = await collection
        .find({ _type: 'nodes' })
        .sort({ chunkIndex: 1 })
        .toArray();

      const allNodes = nodeChunks.flatMap((chunk) => chunk.nodes);

      const data = {
        M: metadata.M,
        efConstruction: metadata.efConstruction,
        efSearch: metadata.efSearch,
        dimensions: metadata.dimensions,
        entryPoint: metadata.entryPoint,
        maxLevel: metadata.maxLevel,
        insertCount: metadata.insertCount,
        nodes: allNodes,
      };

      const index = HNSWIndex.deserialize(data);
      console.log(`[HNSW] Loaded index with ${index.size()} nodes from MongoDB`);
      return index;
    } catch (err) {
      console.error('[HNSW] Failed to load index:', err.message);
      return null;
    }
  }
}

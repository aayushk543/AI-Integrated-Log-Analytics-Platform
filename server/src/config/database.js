/**
 * MongoDB connection manager with time-series collection setup
 * and compound indexes for efficient querying.
 */
import mongoose from 'mongoose';
import { MONGO } from './constants.js';

let isConnected = false;

/**
 * Connect to MongoDB and initialize collections/indexes.
 * @returns {Promise<mongoose.Connection>}
 */
export async function connectDatabase() {
  if (isConnected) return mongoose.connection;

  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/log-analytics';

  try {
    await mongoose.connect(uri, {
      minPoolSize: MONGO.POOL_MIN,
      maxPoolSize: MONGO.POOL_MAX,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    isConnected = true;
    console.log('[MongoDB] Connected successfully');

    await initializeCollections();
    return mongoose.connection;
  } catch (err) {
    console.error('[MongoDB] Connection failed:', err.message);
    throw err;
  }
}

/**
 * Create time-series collection and indexes if they don't exist.
 */
async function initializeCollections() {
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const collectionNames = collections.map((c) => c.name);

  // Create time-series collection for logs
  if (!collectionNames.includes('logs')) {
    try {
      await db.createCollection('logs', {
        timeseries: {
          timeField: MONGO.TIME_SERIES.TIME_FIELD,
          metaField: MONGO.TIME_SERIES.META_FIELD,
          granularity: MONGO.TIME_SERIES.GRANULARITY,
        },
        expireAfterSeconds: MONGO.LOG_TTL_DAYS * 24 * 60 * 60,
      });
      console.log('[MongoDB] Created time-series collection: logs');
    } catch (err) {
      // Collection may already exist from a prior run
      if (err.codeName !== 'NamespaceExists') {
        console.warn('[MongoDB] Could not create time-series collection:', err.message);
      }
    }
  }

  // Create compound indexes
  const logsCollection = db.collection('logs');
  try {
    await logsCollection.createIndex(
      { 'metadata.source': 1, timestamp: -1 },
      { name: 'idx_source_timestamp', background: true }
    );
    await logsCollection.createIndex(
      { level: 1, timestamp: -1 },
      { name: 'idx_level_timestamp', background: true }
    );
    await logsCollection.createIndex(
      { 'anomaly.isAnomaly': 1, timestamp: -1 },
      { name: 'idx_anomaly_timestamp', background: true }
    );
    await logsCollection.createIndex(
      { message: 'text' },
      { name: 'idx_message_text', background: true }
    );
    console.log('[MongoDB] Indexes created/verified');
  } catch (err) {
    console.warn('[MongoDB] Index creation warning:', err.message);
  }
}

/**
 * Check MongoDB connectivity.
 * @returns {Promise<{connected: boolean, latencyMs: number}>}
 */
export async function mongoHealthCheck() {
  try {
    const start = Date.now();
    await mongoose.connection.db.admin().ping();
    return { connected: true, latencyMs: Date.now() - start };
  } catch {
    return { connected: false, latencyMs: -1 };
  }
}

/**
 * Gracefully close MongoDB connection.
 */
export async function closeDatabase() {
  if (isConnected) {
    await mongoose.disconnect();
    isConnected = false;
    console.log('[MongoDB] Disconnected gracefully');
  }
}

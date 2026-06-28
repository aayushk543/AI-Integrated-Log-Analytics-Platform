/**
 * Log model — stored in a MongoDB time-series collection.
 * Each document represents a single log entry with optional
 * vector embedding and anomaly metadata.
 */
import mongoose from 'mongoose';
import { SEVERITY_LEVELS, EMBEDDING } from '../config/constants.js';

const logSchema = new mongoose.Schema(
  {
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    metadata: {
      source: { type: String, default: 'unknown' },
      service: { type: String, default: 'default' },
      host: { type: String, default: 'localhost' },
      environment: {
        type: String,
        enum: ['production', 'staging', 'development', 'test'],
        default: 'development',
      },
    },
    level: {
      type: String,
      enum: SEVERITY_LEVELS,
      required: true,
      default: 'INFO',
      uppercase: true,
    },
    message: {
      type: String,
      required: true,
      maxlength: 10000,
    },
    structured: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    embedding: {
      type: [Number],
      validate: {
        validator: function (v) {
          return !v || v.length === 0 || v.length === EMBEDDING.DIMENSIONS;
        },
        message: `Embedding must have exactly ${EMBEDDING.DIMENSIONS} dimensions`,
      },
      select: false, // Don't include in default queries (large field)
    },
    anomaly: {
      isAnomaly: { type: Boolean, default: false },
      score: { type: Number, default: 0 },
      type: {
        type: String,
        enum: ['volume_spike', 'novel_pattern', 'error_rate', 'z_score', null],
        default: null,
      },
      explanation: { type: String, default: null },
    },
    traceId: { type: String, default: null },
    spanId: { type: String, default: null },
  },
  {
    timestamps: false, // We manage our own timestamp field
    versionKey: false,
    collection: 'logs',
  }
);

// Compound indexes for common query patterns
logSchema.index({ 'metadata.source': 1, timestamp: -1 });
logSchema.index({ level: 1, timestamp: -1 });
logSchema.index({ 'anomaly.isAnomaly': 1, timestamp: -1 });

const Log = mongoose.model('Log', logSchema);
export default Log;

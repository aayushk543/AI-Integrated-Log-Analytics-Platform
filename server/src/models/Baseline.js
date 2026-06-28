/**
 * Baseline model — stores rolling statistical baselines
 * for anomaly detection comparisons.
 */
import mongoose from 'mongoose';

const statsSubSchema = new mongoose.Schema(
  {
    mean: { type: Number, default: 0 },
    stddev: { type: Number, default: 0 },
    p95: { type: Number, default: 0 },
    p99: { type: Number, default: 0 },
    count: { type: Number, default: 0 },
  },
  { _id: false }
);

const baselineSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      required: true,
      index: true,
    },
    period: {
      type: String,
      enum: ['5m', '15m', '1h', '24h'],
      required: true,
    },
    metrics: {
      logVolume: { type: statsSubSchema, default: () => ({}) },
      errorRate: { type: statsSubSchema, default: () => ({}) },
      warnRate: { type: statsSubSchema, default: () => ({}) },
      volumeByLevel: {
        type: Map,
        of: statsSubSchema,
        default: () => new Map(),
      },
    },
    patternFrequencies: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    calculatedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
      index: { expireAfterSeconds: 0 },
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

baselineSchema.index({ source: 1, period: 1 }, { unique: true });

const Baseline = mongoose.model('Baseline', baselineSchema);
export default Baseline;

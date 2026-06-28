/**
 * Alert configuration model — defines rules for triggering
 * alerts based on log patterns, error rates, and anomalies.
 */
import mongoose from 'mongoose';

const alertSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      default: '',
      maxlength: 1000,
    },
    condition: {
      type: {
        type: String,
        enum: ['error_rate', 'volume_spike', 'pattern_match', 'anomaly_score'],
        required: true,
      },
      threshold: {
        type: Number,
        required: true,
        min: 0,
      },
      window: {
        type: Number,
        required: true,
        default: 300, // seconds (5 minutes)
        min: 30,
      },
      pattern: {
        type: String,
        default: null,
      },
      source: {
        type: String,
        default: null, // null = all sources
      },
    },
    action: {
      type: {
        type: String,
        enum: ['webhook', 'in_app'],
        default: 'in_app',
      },
      webhookUrl: {
        type: String,
        default: null,
      },
      enabled: {
        type: Boolean,
        default: true,
      },
    },
    status: {
      type: String,
      enum: ['active', 'paused', 'triggered'],
      default: 'active',
    },
    lastTriggered: {
      type: Date,
      default: null,
    },
    triggerCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

alertSchema.index({ status: 1, 'condition.type': 1 });

const Alert = mongoose.model('Alert', alertSchema);
export default Alert;

/**
 * Alert History — records each time an alert fires.
 */
const alertHistorySchema = new mongoose.Schema(
  {
    alertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Alert',
      required: true,
    },
    alertName: { type: String, required: true },
    conditionType: { type: String, required: true },
    triggerValue: { type: Number, required: true },
    threshold: { type: Number, required: true },
    severity: {
      type: String,
      enum: ['critical', 'warning', 'info'],
      default: 'warning',
    },
    explanation: { type: String, default: null },
    relatedLogs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Log' }],
    status: {
      type: String,
      enum: ['active', 'acknowledged', 'resolved'],
      default: 'active',
    },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

alertHistorySchema.index({ alertId: 1, createdAt: -1 });
alertHistorySchema.index({ status: 1, createdAt: -1 });

export const AlertHistory = mongoose.model('AlertHistory', alertHistorySchema);

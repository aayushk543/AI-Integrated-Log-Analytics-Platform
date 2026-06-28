/**
 * Formatting utilities for the dashboard.
 */
import { format, formatDistanceToNow, isValid } from 'date-fns';

export function formatTimestamp(ts) {
  const d = new Date(ts);
  if (!isValid(d)) return '—';
  return format(d, 'HH:mm:ss.SSS');
}

export function formatFullTimestamp(ts) {
  const d = new Date(ts);
  if (!isValid(d)) return '—';
  return format(d, 'yyyy-MM-dd HH:mm:ss');
}

export function getRelativeTime(ts) {
  const d = new Date(ts);
  if (!isValid(d)) return '—';
  return formatDistanceToNow(d, { addSuffix: true });
}

export function formatNumber(n) {
  if (n === null || n === undefined) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

export function formatPercentage(n, decimals = 1) {
  if (n === null || n === undefined) return '—';
  return `${(n * 100).toFixed(decimals)}%`;
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let b = bytes;
  while (b >= 1024 && i < units.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(1)} ${units[i]}`;
}

export function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

export function truncateText(text, maxLen = 100) {
  if (!text) return '';
  return text.length > maxLen ? text.slice(0, maxLen) + '…' : text;
}

export function getSeverityColor(level) {
  const map = {
    ERROR: 'var(--accent-red)',
    FATAL: 'var(--accent-red)',
    WARN: 'var(--accent-amber)',
    INFO: 'var(--accent-blue)',
    DEBUG: 'var(--accent-purple)',
    TRACE: 'var(--text-muted)',
  };
  return map[level] || 'var(--text-secondary)';
}

export function getSeverityBadgeClass(level) {
  const map = {
    ERROR: 'badge-error',
    FATAL: 'badge-fatal',
    WARN: 'badge-warn',
    INFO: 'badge-info',
    DEBUG: 'badge-debug',
    TRACE: 'badge-trace',
  };
  return `badge ${map[level] || 'badge-trace'}`;
}

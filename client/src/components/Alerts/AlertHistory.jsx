import React, { useState } from 'react';
import { Clock, CheckCircle, XCircle, AlertTriangle, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import Badge from '../shared/Badge';
import { getRelativeTime, formatFullTimestamp } from '../../utils/formatters';

const MOCK_HISTORY = [
  { _id: 'h1', alertName: 'High Error Rate', conditionType: 'error_rate', triggerValue: 8.3, threshold: 5, severity: 'critical', status: 'active',
    explanation: 'Error rate surged to 8.3% (baseline 1.2%). The auth-service is returning 401 Unauthorized errors at 10x normal rate. Root cause: JWT signing key rotation failed — cert-manager did not pick up the renewed key from the secrets store.',
    createdAt: new Date(Date.now() - 180000).toISOString(), relatedService: 'auth-service' },
  { _id: 'h2', alertName: 'Payment Service Spike', conditionType: 'volume_spike', triggerValue: 7.2, threshold: 5, severity: 'warning', status: 'acknowledged',
    explanation: 'Log volume from payment-service increased 7.2x above baseline. Correlated with a surge in retry attempts after upstream payment gateway began returning 502 Bad Gateway responses.',
    createdAt: new Date(Date.now() - 900000).toISOString(), acknowledgedAt: new Date(Date.now() - 600000).toISOString(), relatedService: 'payment-service' },
  { _id: 'h3', alertName: 'Novel Error Pattern', conditionType: 'anomaly_score', triggerValue: 3.8, threshold: 2.5, severity: 'warning', status: 'resolved',
    explanation: 'Previously unseen error pattern: "consensus failure in raft cluster node-3". This error has not appeared in the last 30 days. Likely caused by a network partition during rolling update of the cluster.',
    createdAt: new Date(Date.now() - 3600000).toISOString(), resolvedAt: new Date(Date.now() - 2400000).toISOString(), relatedService: 'order-service' },
  { _id: 'h4', alertName: 'High Error Rate', conditionType: 'error_rate', triggerValue: 6.1, threshold: 5, severity: 'warning', status: 'resolved',
    explanation: 'Error rate elevated to 6.1%. Caused by a brief outage of the inventory-service Redis cluster. The service was unable to validate stock levels, causing cascading 500 errors on order creation.',
    createdAt: new Date(Date.now() - 7200000).toISOString(), resolvedAt: new Date(Date.now() - 6000000).toISOString(), relatedService: 'inventory-service' },
  { _id: 'h5', alertName: 'Auth Failures Monitor', conditionType: 'pattern_match', triggerValue: 47, threshold: 10, severity: 'critical', status: 'active',
    explanation: '47 authentication failures detected in a 5-minute window. Multiple distinct IPs are attempting credential stuffing against the /api/auth/login endpoint. Recommend enabling additional rate limiting on the auth endpoint.',
    createdAt: new Date(Date.now() - 420000).toISOString(), relatedService: 'auth-service' },
  { _id: 'h6', alertName: 'Payment Service Spike', conditionType: 'volume_spike', triggerValue: 5.4, threshold: 5, severity: 'info', status: 'resolved',
    explanation: 'Moderate volume spike from payment-service during peak shopping hours (11:00-13:00 UTC). This appears to be normal seasonal traffic increase rather than an anomaly.',
    createdAt: new Date(Date.now() - 14400000).toISOString(), resolvedAt: new Date(Date.now() - 13000000).toISOString(), relatedService: 'payment-service' },
];

const STATUS_STYLES = {
  active: { color: 'var(--accent-red)', bg: 'var(--accent-red-subtle)', label: 'Active', icon: AlertTriangle },
  acknowledged: { color: 'var(--accent-amber)', bg: 'var(--accent-amber-subtle)', label: 'Acknowledged', icon: Clock },
  resolved: { color: 'var(--accent-green)', bg: 'var(--accent-green-subtle)', label: 'Resolved', icon: CheckCircle },
};

export default function AlertHistory() {
  const [expanded, setExpanded] = useState(new Set());
  const [filter, setFilter] = useState('');

  const toggle = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const filtered = filter ? MOCK_HISTORY.filter((h) => h.status === filter) : MOCK_HISTORY;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Filters */}
      <div style={{ display: 'flex', gap: 8 }}>
        {['', 'active', 'acknowledged', 'resolved'].map((s) => (
          <button key={s} onClick={() => setFilter(s)}
            className={`btn btn-sm ${filter === s ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.75rem' }}
          >
            {s || 'All'} {s && `(${MOCK_HISTORY.filter((h) => h.status === s).length})`}
          </button>
        ))}
      </div>

      {/* History entries */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {filtered.map((entry, i) => {
          const isOpen = expanded.has(entry._id);
          const statusStyle = STATUS_STYLES[entry.status];
          const StatusIcon = statusStyle.icon;

          return (
            <div key={entry._id} className="glass-card" style={{
              padding: 0, overflow: 'hidden',
              animation: `fadeInUp ${200 + i * 50}ms ease-out both`,
            }}>
              {/* Entry header */}
              <div onClick={() => toggle(entry._id)} style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '14px 20px', cursor: 'pointer',
                transition: 'background var(--transition-fast)',
              }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
              >
                <StatusIcon size={16} style={{ color: statusStyle.color, flexShrink: 0 }} />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{entry.alertName}</span>
                    <span className={`badge ${entry.severity === 'critical' ? 'badge-critical' : entry.severity === 'warning' ? 'badge-warn' : 'badge-info'}`}>
                      {entry.severity}
                    </span>
                    <span style={{ padding: '2px 8px', borderRadius: 'var(--radius-full)', background: statusStyle.bg, color: statusStyle.color, fontSize: '0.6875rem', fontWeight: 600 }}>
                      {statusStyle.label}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {entry.relatedService} · Triggered at {entry.triggerValue} (threshold: {entry.threshold}) · {getRelativeTime(entry.createdAt)}
                  </div>
                </div>

                {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </div>

              {/* Expanded detail */}
              {isOpen && (
                <div style={{
                  padding: '0 20px 20px',
                  borderTop: '1px solid var(--border-subtle)',
                  animation: 'fadeInUp 200ms ease-out',
                }}>
                  {/* AI Explanation */}
                  <div style={{
                    margin: '16px 0', padding: 16, borderRadius: 'var(--radius-md)',
                    background: 'rgba(139, 92, 246, 0.06)',
                    border: '1px solid rgba(139, 92, 246, 0.15)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: 'var(--accent-purple)', fontWeight: 600, fontSize: '0.75rem' }}>
                      <Sparkles size={12} /> AI Root Cause Analysis
                    </div>
                    <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>
                      {entry.explanation}
                    </p>
                  </div>

                  {/* Timeline */}
                  <div style={{ display: 'flex', gap: 24, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    <div><strong>Triggered:</strong> {formatFullTimestamp(entry.createdAt)}</div>
                    {entry.acknowledgedAt && <div><strong>Acknowledged:</strong> {formatFullTimestamp(entry.acknowledgedAt)}</div>}
                    {entry.resolvedAt && <div><strong>Resolved:</strong> {formatFullTimestamp(entry.resolvedAt)}</div>}
                  </div>

                  {/* Actions */}
                  {entry.status === 'active' && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button className="btn btn-secondary btn-sm">
                        <Clock size={12} /> Acknowledge
                      </button>
                      <button className="btn btn-primary btn-sm">
                        <CheckCircle size={12} /> Resolve
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

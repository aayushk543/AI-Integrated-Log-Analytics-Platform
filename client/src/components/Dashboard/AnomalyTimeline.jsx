import React, { useState } from 'react';
import { Zap, ChevronDown, ChevronUp, Clock, Search, AlertTriangle, TrendingUp, Sparkles } from 'lucide-react';
import Card from '../shared/Card';
import Badge from '../shared/Badge';
import { getRelativeTime } from '../../utils/formatters';

const ANOMALY_ICONS = {
  volume_spike: TrendingUp,
  error_rate: AlertTriangle,
  novel_pattern: Sparkles,
  z_score: Zap,
};

const ANOMALY_LABELS = {
  volume_spike: 'Volume Spike',
  error_rate: 'Error Rate',
  novel_pattern: 'Novel Pattern',
  z_score: 'Statistical Outlier',
};

export default function AnomalyTimeline({ anomalies = [] }) {
  const [expanded, setExpanded] = useState(new Set());

  const toggle = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  return (
    <Card title="Anomaly Timeline" icon={Zap} style={{ flex: 1, maxHeight: 500, overflowY: 'auto' }}>
      {anomalies.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-muted)' }}>
          <Zap size={32} style={{ marginBottom: 8, opacity: 0.3 }} />
          <div>No anomalies detected</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {anomalies.slice(0, 15).map((anomaly, i) => {
            const isOpen = expanded.has(anomaly._id);
            const type = anomaly.anomaly?.type || 'z_score';
            const TypeIcon = ANOMALY_ICONS[type] || Zap;
            const score = parseFloat(anomaly.anomaly?.score || 0);
            const severityColor = score > 3 ? 'var(--accent-red)' : score > 1.5 ? 'var(--accent-amber)' : 'var(--accent-blue)';

            return (
              <div key={anomaly._id || i} style={{
                borderLeft: `3px solid ${severityColor}`,
                borderRadius: '0 var(--radius-md) var(--radius-md) 0',
                background: isOpen ? 'rgba(255,255,255,0.02)' : 'transparent',
                transition: 'all var(--transition-fast)',
                animation: `fadeInUp ${300 + i * 50}ms ease-out both`,
              }}>
                {/* Header */}
                <div onClick={() => toggle(anomaly._id)} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '12px 16px', cursor: 'pointer',
                  transition: 'background var(--transition-fast)',
                }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = isOpen ? 'rgba(255,255,255,0.02)' : 'transparent'}
                >
                  {/* Pulsing dot for unacknowledged */}
                  <div style={{
                    width: 8, height: 8, borderRadius: '50%',
                    background: severityColor, flexShrink: 0,
                    animation: 'pulse 2s ease-in-out infinite',
                    boxShadow: `0 0 8px ${severityColor}`,
                  }} />

                  <TypeIcon size={16} style={{ color: severityColor, flexShrink: 0 }} />

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {ANOMALY_LABELS[type]}
                      </span>
                      <Badge level={anomaly.level || 'ERROR'} />
                    </div>
                    <div style={{
                      fontSize: '0.75rem', color: 'var(--text-muted)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {anomaly.metadata?.service || 'unknown'} · {anomaly.message?.slice(0, 60)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
                      {getRelativeTime(anomaly.timestamp)}
                    </span>
                    {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </div>
                </div>

                {/* Expanded content */}
                {isOpen && (
                  <div style={{
                    padding: '0 16px 16px', animation: 'fadeInUp 200ms ease-out',
                  }}>
                    {/* Score */}
                    <div style={{
                      display: 'flex', gap: 16, marginBottom: 12,
                      fontSize: '0.75rem', color: 'var(--text-muted)',
                    }}>
                      <span>Score: <strong style={{ color: severityColor }}>{score.toFixed(2)}</strong></span>
                      <span>Service: <strong style={{ color: 'var(--text-secondary)' }}>{anomaly.metadata?.service}</strong></span>
                    </div>

                    {/* LLM Explanation */}
                    {anomaly.anomaly?.explanation && (
                      <div style={{
                        padding: 14, borderRadius: 'var(--radius-md)',
                        background: 'rgba(139, 92, 246, 0.06)',
                        border: '1px solid rgba(139, 92, 246, 0.15)',
                        fontSize: '0.8125rem', color: 'var(--text-secondary)',
                        lineHeight: 1.6,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: 'var(--accent-purple)', fontWeight: 600, fontSize: '0.75rem' }}>
                          <Sparkles size={12} /> AI Analysis
                        </div>
                        {anomaly.anomaly.explanation}
                      </div>
                    )}

                    {/* Full message */}
                    <div style={{
                      marginTop: 10, padding: 10, borderRadius: 'var(--radius-sm)',
                      background: 'rgba(0,0,0,0.3)',
                      fontFamily: 'var(--font-mono)', fontSize: '0.75rem',
                      color: 'var(--text-secondary)', lineHeight: 1.5,
                      wordBreak: 'break-all',
                    }}>
                      {anomaly.message}
                    </div>

                    <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={(e) => e.stopPropagation()}>
                      <Search size={12} /> Find Similar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

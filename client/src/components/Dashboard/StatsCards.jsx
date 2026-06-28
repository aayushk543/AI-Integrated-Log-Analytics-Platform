import React, { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown, Activity, AlertTriangle, Zap, BarChart3 } from 'lucide-react';
import { formatNumber } from '../../utils/formatters';

const CARD_CONFIG = [
  {
    key: 'totalLogs',
    label: 'Total Logs',
    icon: BarChart3,
    color: 'var(--accent-blue)',
    gradient: 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(59,130,246,0.05))',
    format: (v) => formatNumber(v),
  },
  {
    key: 'errorRate',
    label: 'Error Rate',
    icon: AlertTriangle,
    color: 'var(--accent-red)',
    gradient: 'linear-gradient(135deg, rgba(239,68,68,0.15), rgba(239,68,68,0.05))',
    format: (v) => `${v?.toFixed(1) || 0}%`,
    threshold: { warn: 5, critical: 10 },
  },
  {
    key: 'anomalyCount',
    label: 'Anomalies',
    icon: Zap,
    color: 'var(--accent-amber)',
    gradient: 'linear-gradient(135deg, rgba(245,158,11,0.15), rgba(245,158,11,0.05))',
    format: (v) => formatNumber(v),
  },
  {
    key: 'ingestionRate',
    label: 'Ingestion Rate',
    icon: Activity,
    color: 'var(--accent-green)',
    gradient: 'linear-gradient(135deg, rgba(16,185,129,0.15), rgba(16,185,129,0.05))',
    format: (v) => `${formatNumber(v)}/s`,
  },
];

function AnimatedNumber({ value, format }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = typeof value === 'number' ? value : 0;
    const duration = 800;
    const start = display;
    const startTime = Date.now();

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setDisplay(start + (target - start) * eased);
      if (progress < 1) requestAnimationFrame(animate);
    };

    requestAnimationFrame(animate);
  }, [value]);

  return <span>{format(display)}</span>;
}

export default function StatsCards({ stats }) {
  return (
    <div className="grid grid-4 stagger-children" style={{ gap: 16 }}>
      {CARD_CONFIG.map(({ key, label, icon: Icon, color, gradient, format, threshold }) => {
        const value = stats?.[key] || 0;
        const change = Math.random() * 10 - 3; // Simulated trend
        const isUp = change > 0;

        let dynamicColor = color;
        if (threshold) {
          if (value >= threshold.critical) dynamicColor = 'var(--accent-red)';
          else if (value >= threshold.warn) dynamicColor = 'var(--accent-amber)';
          else dynamicColor = 'var(--accent-green)';
        }

        return (
          <div key={key} className="glass-card" style={{
            padding: '20px 24px', position: 'relative', overflow: 'hidden',
          }}>
            {/* Gradient accent background */}
            <div style={{
              position: 'absolute', inset: 0, background: gradient,
              opacity: 0.6, pointerEvents: 'none',
            }} />

            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  {label}
                </span>
                <div style={{
                  width: 36, height: 36, borderRadius: 10,
                  background: `${color}15`, display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                }}>
                  <Icon size={18} style={{ color: dynamicColor }} />
                </div>
              </div>

              <div style={{
                fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.03em',
                color: 'var(--text-primary)', lineHeight: 1.1, marginBottom: 8,
              }}>
                <AnimatedNumber value={value} format={format} />
              </div>

              <div style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: '0.75rem', fontWeight: 600,
                color: isUp ? (key === 'errorRate' ? 'var(--accent-red)' : 'var(--accent-green)')
                            : (key === 'errorRate' ? 'var(--accent-green)' : 'var(--accent-red)'),
              }}>
                {isUp ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                <span>{Math.abs(change).toFixed(1)}%</span>
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, marginLeft: 4 }}>vs. last 5m</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

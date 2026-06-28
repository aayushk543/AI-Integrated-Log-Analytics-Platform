import React, { useMemo } from 'react';
import Card from '../shared/Card';
import { Gauge } from 'lucide-react';

export default function ErrorRateGauge({ errorRate = 2.3 }) {
  const { angle, color, status, glowColor } = useMemo(() => {
    const clampedRate = Math.min(Math.max(errorRate, 0), 20);
    const a = (clampedRate / 20) * 180; // Map 0-20% to 0-180 degrees
    let c, s, g;
    if (clampedRate < 3) { c = '#10b981'; s = 'Normal'; g = 'rgba(16,185,129,0.3)'; }
    else if (clampedRate < 7) { c = '#f59e0b'; s = 'Elevated'; g = 'rgba(245,158,11,0.3)'; }
    else { c = '#ef4444'; s = 'Critical'; g = 'rgba(239,68,68,0.3)'; }
    return { angle: a, color: c, status: s, glowColor: g };
  }, [errorRate]);

  const size = 200;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2 + 10;

  // Arc calculation for a semi-circle (180 degrees)
  const startAngle = 180;
  const endAngle = startAngle + angle;

  const polarToCartesian = (a) => ({
    x: cx + radius * Math.cos((a * Math.PI) / 180),
    y: cy + radius * Math.sin((a * Math.PI) / 180),
  });

  const bgStart = polarToCartesian(180);
  const bgEnd = polarToCartesian(360);
  const bgPath = `M ${bgStart.x} ${bgStart.y} A ${radius} ${radius} 0 ${180 > 180 ? 1 : 0} 1 ${bgEnd.x} ${bgEnd.y}`;

  const valStart = polarToCartesian(startAngle);
  const valEnd = polarToCartesian(endAngle);
  const largeArc = angle > 180 ? 1 : 0;
  const valPath = `M ${valStart.x} ${valStart.y} A ${radius} ${radius} 0 ${largeArc} 1 ${valEnd.x} ${valEnd.y}`;

  return (
    <Card title="Error Rate" icon={Gauge} style={{ flex: 1 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 0' }}>
        <svg width={size} height={size / 2 + 30} viewBox={`0 0 ${size} ${size / 2 + 30}`}>
          <defs>
            <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
            <filter id="gaugeShadow">
              <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor={glowColor} floodOpacity="1" />
            </filter>
          </defs>

          {/* Background arc */}
          <path d={bgPath} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={strokeWidth} strokeLinecap="round" />

          {/* Value arc */}
          {angle > 0 && (
            <path d={valPath} fill="none" stroke={color} strokeWidth={strokeWidth}
              strokeLinecap="round" filter="url(#gaugeShadow)"
              style={{ transition: 'all 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
            />
          )}

          {/* Center text */}
          <text x={cx} y={cy - 10} textAnchor="middle" fill="var(--text-primary)"
            fontSize="32" fontWeight="800" fontFamily="var(--font-sans)">
            {errorRate.toFixed(1)}%
          </text>
          <text x={cx} y={cy + 14} textAnchor="middle" fill="var(--text-muted)"
            fontSize="11" fontWeight="500" fontFamily="var(--font-sans)">
            of requests
          </text>
        </svg>

        {/* Status label */}
        <div style={{
          marginTop: 8, padding: '5px 16px',
          borderRadius: 'var(--radius-full)',
          background: `${color}20`, color,
          fontSize: '0.8125rem', fontWeight: 600,
          letterSpacing: '0.02em',
        }}>
          {status}
        </div>

        {/* Scale labels */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', width: size - 20,
          fontSize: '0.6875rem', color: 'var(--text-muted)', marginTop: 8,
        }}>
          <span>0%</span>
          <span>10%</span>
          <span>20%</span>
        </div>
      </div>
    </Card>
  );
}

import React, { useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { BarChart3 } from 'lucide-react';
import Card from '../shared/Card';

// Generate 24 hours of realistic mock data
function generateMockVolumeData() {
  const data = [];
  const now = Date.now();
  for (let i = 1440; i >= 0; i--) {
    const t = new Date(now - i * 60000);
    const hour = t.getHours();
    // Simulate day/night cycle with noise
    const baseMultiplier = hour >= 8 && hour <= 20 ? 1 : 0.3;
    const noise = () => Math.random() * 0.4 + 0.8;
    // Add anomaly spikes
    const spike = (i > 600 && i < 610) || (i > 300 && i < 305) ? 3 : 1;

    data.push({
      time: t.toISOString(),
      label: `${String(hour).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`,
      ERROR: Math.floor(8 * baseMultiplier * noise() * spike * (spike > 1 ? 4 : 1)),
      WARN: Math.floor(25 * baseMultiplier * noise() * spike),
      INFO: Math.floor(200 * baseMultiplier * noise() * spike),
      DEBUG: Math.floor(80 * baseMultiplier * noise()),
    });
  }
  return data;
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload) return null;
  const total = payload.reduce((s, p) => s + (p.value || 0), 0);
  return (
    <div style={{
      background: 'rgba(15, 20, 35, 0.95)', backdropFilter: 'blur(8px)',
      border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)',
      padding: '12px 16px', boxShadow: 'var(--shadow-lg)',
    }}>
      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: 8 }}>
        {total.toLocaleString()} <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-muted)' }}>logs/min</span>
      </div>
      {payload.reverse().map((p) => (
        <div key={p.dataKey} style={{ display: 'flex', justifyContent: 'space-between', gap: 24, fontSize: '0.8125rem', padding: '2px 0' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: p.color }} />
            {p.dataKey}
          </span>
          <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
};

export default function LogVolumeChart() {
  const data = useMemo(() => generateMockVolumeData(), []);

  // Show every 60th label (hourly)
  const filteredData = data.filter((_, i) => i % 60 === 0 || i === data.length - 1);

  return (
    <Card title="Log Volume" icon={BarChart3} style={{ flex: 2 }}>
      <div style={{ width: '100%', height: 300 }}>
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="errorGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ef4444" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="warnGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="infoGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="debugGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis
              dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
              tickLine={false} interval={59}
            />
            <YAxis
              tick={{ fill: '#64748b', fontSize: 11 }}
              axisLine={false} tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="DEBUG" stackId="1" stroke="#8b5cf6" fill="url(#debugGrad)" strokeWidth={0} />
            <Area type="monotone" dataKey="INFO" stackId="1" stroke="#3b82f6" fill="url(#infoGrad)" strokeWidth={0} />
            <Area type="monotone" dataKey="WARN" stackId="1" stroke="#f59e0b" fill="url(#warnGrad)" strokeWidth={0} />
            <Area type="monotone" dataKey="ERROR" stackId="1" stroke="#ef4444" fill="url(#errorGrad)" strokeWidth={1.5} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {/* Legend */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 24, marginTop: 12 }}>
        {[
          { label: 'ERROR', color: '#ef4444' },
          { label: 'WARN', color: '#f59e0b' },
          { label: 'INFO', color: '#3b82f6' },
          { label: 'DEBUG', color: '#8b5cf6' },
        ].map(({ label, color }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <div style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
            {label}
          </div>
        ))}
      </div>
    </Card>
  );
}

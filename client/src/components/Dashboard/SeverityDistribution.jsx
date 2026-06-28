import React, { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';
import Card from '../shared/Card';
import { formatNumber } from '../../utils/formatters';

const SEVERITY_CONFIG = [
  { name: 'INFO', color: '#3b82f6', value: 45200 },
  { name: 'DEBUG', color: '#8b5cf6', value: 18700 },
  { name: 'WARN', color: '#f59e0b', value: 4300 },
  { name: 'ERROR', color: '#ef4444', value: 1800 },
  { name: 'TRACE', color: '#64748b', value: 8500 },
];

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.[0]) return null;
  const d = payload[0];
  return (
    <div style={{
      background: 'rgba(15, 20, 35, 0.95)', backdropFilter: 'blur(8px)',
      border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)',
      padding: '10px 14px', boxShadow: 'var(--shadow-lg)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 10, height: 10, borderRadius: 3, background: d.payload.color }} />
        <span style={{ fontWeight: 600 }}>{d.name}</span>
      </div>
      <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: 4 }}>
        {formatNumber(d.value)}
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 6 }}>
          ({((d.value / SEVERITY_CONFIG.reduce((s, c) => s + c.value, 0)) * 100).toFixed(1)}%)
        </span>
      </div>
    </div>
  );
};

export default function SeverityDistribution() {
  const total = useMemo(() => SEVERITY_CONFIG.reduce((s, c) => s + c.value, 0), []);

  return (
    <Card title="Severity Distribution" icon={PieIcon} style={{ flex: 1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 180, height: 180, position: 'relative' }}>
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={SEVERITY_CONFIG}
                cx="50%" cy="50%"
                innerRadius={55} outerRadius={80}
                paddingAngle={3} dataKey="value"
                animationBegin={0} animationDuration={1000}
                animationEasing="ease-out"
                stroke="none"
              >
                {SEVERITY_CONFIG.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          {/* Center total */}
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)', textAlign: 'center',
          }}>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, lineHeight: 1 }}>
              {formatNumber(total)}
            </div>
            <div style={{ fontSize: '0.625rem', color: 'var(--text-muted)', marginTop: 2 }}>TOTAL</div>
          </div>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
          {SEVERITY_CONFIG.map(({ name, color, value }) => (
            <div key={name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>{name}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.8125rem', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                  {formatNumber(value)}
                </span>
                <span style={{
                  fontSize: '0.6875rem', color: 'var(--text-muted)',
                  minWidth: 36, textAlign: 'right',
                }}>
                  {((value / total) * 100).toFixed(1)}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

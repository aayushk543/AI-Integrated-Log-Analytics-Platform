import React from 'react';
import { RefreshCw, Clock } from 'lucide-react';

const TIME_RANGES = [
  { label: '15m', value: 15 },
  { label: '1h', value: 60 },
  { label: '6h', value: 360 },
  { label: '24h', value: 1440 },
  { label: '7d', value: 10080 },
];

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  explorer: 'Log Explorer',
  search: 'Semantic Search',
  alerts: 'Alert Management',
};

export default function Header({ currentPage, timeRange, onTimeRangeChange, onRefresh, connected }) {
  return (
    <header style={{
      height: 'var(--header-height)', display: 'flex', alignItems: 'center',
      justifyContent: 'space-between', padding: '0 28px',
      borderBottom: '1px solid var(--border-subtle)',
      background: 'rgba(10, 14, 26, 0.8)', backdropFilter: 'blur(12px)',
      position: 'sticky', top: 0, zIndex: 50,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
          {PAGE_TITLES[currentPage] || 'Dashboard'}
        </h1>
        {connected && (
          <div className="live-indicator">
            <div className="live-dot" />
            <span>Live</span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {/* Time range selector */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 2,
          background: 'var(--bg-card)', borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-subtle)', padding: 3,
        }}>
          <Clock size={14} style={{ color: 'var(--text-muted)', margin: '0 8px 0 6px' }} />
          {TIME_RANGES.map(({ label, value }) => (
            <button key={value} onClick={() => onTimeRangeChange(value)}
              style={{
                padding: '5px 12px', border: 'none', borderRadius: 'var(--radius-sm)',
                fontSize: '0.75rem', fontWeight: 600, fontFamily: 'var(--font-sans)',
                cursor: 'pointer', transition: 'all var(--transition-fast)',
                background: timeRange === value ? 'var(--accent-blue)' : 'transparent',
                color: timeRange === value ? 'white' : 'var(--text-muted)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Refresh button */}
        <button onClick={onRefresh} className="btn-icon" data-tooltip="Refresh data">
          <RefreshCw size={16} />
        </button>
      </div>
    </header>
  );
}

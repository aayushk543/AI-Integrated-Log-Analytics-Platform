import React from 'react';

export default function Spinner({ size = 32, text = '' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 24 }}>
      <svg width={size} height={size} viewBox="0 0 40 40" style={{ animation: 'spin 1s linear infinite' }}>
        <defs>
          <linearGradient id="spinner-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-blue)" />
            <stop offset="100%" stopColor="var(--accent-purple)" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
        <circle cx="20" cy="20" r="16" fill="none" stroke="url(#spinner-grad)" strokeWidth="3"
          strokeDasharray="75 25" strokeLinecap="round" />
      </svg>
      {text && <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{text}</span>}
    </div>
  );
}

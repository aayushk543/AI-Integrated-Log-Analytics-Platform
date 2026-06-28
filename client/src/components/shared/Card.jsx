import React from 'react';

export default function Card({ title, icon: Icon, children, className = '', accent = false, noPad = false, style = {} }) {
  return (
    <div
      className={`glass-card ${accent ? 'glass-card--accent' : ''} ${className}`}
      style={{ padding: noPad ? 0 : undefined, ...style }}
    >
      {(title || Icon) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          {Icon && <Icon size={18} style={{ color: 'var(--accent-blue)', flexShrink: 0 }} />}
          {title && (
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              {title}
            </h3>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

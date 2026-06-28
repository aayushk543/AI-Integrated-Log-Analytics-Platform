import React from 'react';
import {
  LayoutDashboard, Search, FileText, Bell, Settings, Activity, ChevronLeft, ChevronRight
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'explorer', label: 'Log Explorer', icon: FileText },
  { id: 'search', label: 'Semantic Search', icon: Search },
  { id: 'alerts', label: 'Alerts', icon: Bell },
];

export default function Sidebar({ currentPage, onNavigate, connected, collapsed, onToggleCollapse }) {
  return (
    <aside style={{
      position: 'fixed', left: 0, top: 0, bottom: 0,
      width: collapsed ? 'var(--sidebar-collapsed)' : 'var(--sidebar-width)',
      background: 'rgba(8, 12, 24, 0.95)', backdropFilter: 'blur(16px)',
      borderRight: '1px solid var(--border-subtle)',
      display: 'flex', flexDirection: 'column',
      transition: 'width var(--transition-smooth)',
      zIndex: 100, overflow: 'hidden',
    }}>
      {/* Brand */}
      <div style={{
        padding: collapsed ? '20px 12px' : '20px 24px',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex', alignItems: 'center', gap: 12, minHeight: 64,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: 'var(--gradient-primary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: 'var(--shadow-glow-blue)', flexShrink: 0,
        }}>
          <Activity size={20} color="white" />
        </div>
        {!collapsed && (
          <div style={{ animation: 'fadeIn 200ms ease-out' }}>
            <div style={{
              fontSize: '1.125rem', fontWeight: 800, letterSpacing: '-0.02em',
              background: 'var(--gradient-primary)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>
              LogPulse
            </div>
            <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginTop: -2 }}>
              AI Analytics
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = currentPage === id;
          return (
            <button key={id} onClick={() => onNavigate(id)} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: collapsed ? '12px' : '10px 16px',
              borderRadius: 'var(--radius-md)',
              border: 'none', cursor: 'pointer',
              background: isActive ? 'var(--accent-blue-subtle)' : 'transparent',
              color: isActive ? 'var(--accent-blue)' : 'var(--text-secondary)',
              fontFamily: 'var(--font-sans)', fontSize: '0.875rem', fontWeight: isActive ? 600 : 500,
              transition: 'all var(--transition-fast)',
              justifyContent: collapsed ? 'center' : 'flex-start',
              position: 'relative', textAlign: 'left', width: '100%',
            }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              {isActive && (
                <div style={{
                  position: 'absolute', left: 0, top: '20%', bottom: '20%',
                  width: 3, borderRadius: '0 3px 3px 0',
                  background: 'var(--accent-blue)',
                }} />
              )}
              <Icon size={20} style={{ flexShrink: 0 }} />
              {!collapsed && <span>{label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div style={{ padding: '12px 8px', borderTop: '1px solid var(--border-subtle)' }}>
        {/* Connection status */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: collapsed ? '8px' : '8px 16px',
          justifyContent: collapsed ? 'center' : 'flex-start',
        }}>
          <div className={`live-dot ${connected ? '' : 'live-dot--disconnected'}`} />
          {!collapsed && (
            <span style={{ fontSize: '0.75rem', color: connected ? 'var(--accent-green)' : 'var(--accent-red)' }}>
              {connected ? 'Live' : 'Disconnected'}
            </span>
          )}
        </div>

        {/* Collapse toggle */}
        <button onClick={onToggleCollapse} className="btn-icon" style={{
          width: '100%', marginTop: 8,
          justifyContent: 'center',
        }}>
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>
    </aside>
  );
}

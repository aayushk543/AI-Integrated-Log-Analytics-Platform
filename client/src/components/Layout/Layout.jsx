import React from 'react';
import Sidebar from './Sidebar';
import Header from './Header';

export default function Layout({ children, currentPage, onNavigate, connected, timeRange, onTimeRangeChange, onRefresh, collapsed, onToggleCollapse }) {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar
        currentPage={currentPage}
        onNavigate={onNavigate}
        connected={connected}
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
      />
      <div style={{
        flex: 1,
        marginLeft: collapsed ? 'var(--sidebar-collapsed)' : 'var(--sidebar-width)',
        transition: 'margin-left var(--transition-smooth)',
        display: 'flex', flexDirection: 'column',
      }}>
        <Header
          currentPage={currentPage}
          timeRange={timeRange}
          onTimeRangeChange={onTimeRangeChange}
          onRefresh={onRefresh}
          connected={connected}
        />
        <main style={{ flex: 1, padding: 28, overflowY: 'auto' }}>
          {children}
        </main>
      </div>
    </div>
  );
}

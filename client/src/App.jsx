import React, { useState, useCallback } from 'react';
import Layout from './components/Layout/Layout';
import StatsCards from './components/Dashboard/StatsCards';
import LogVolumeChart from './components/Dashboard/LogVolumeChart';
import ErrorRateGauge from './components/Dashboard/ErrorRateGauge';
import SeverityDistribution from './components/Dashboard/SeverityDistribution';
import AnomalyTimeline from './components/Dashboard/AnomalyTimeline';
import LogExplorer from './components/Search/LogExplorer';
import SemanticSearch from './components/Search/SemanticSearch';
import AlertConfig from './components/Alerts/AlertConfig';
import AlertHistory from './components/Alerts/AlertHistory';
import useWebSocket from './hooks/useWebSocket';

export default function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [timeRange, setTimeRange] = useState(60); // minutes
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const { stats, recentLogs, recentAnomalies, connected } = useWebSocket();

  const handleRefresh = useCallback(() => {
    // Trigger data refetch — in production this would call API endpoints
    console.log('[App] Refreshing data...');
  }, []);

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }} className="stagger-children">
            {/* KPI Cards */}
            <StatsCards stats={stats} />

            {/* Charts Row 1: Volume + Error Rate */}
            <div style={{ display: 'flex', gap: 20 }}>
              <LogVolumeChart />
              <ErrorRateGauge errorRate={stats.errorRate || 2.3} />
            </div>

            {/* Charts Row 2: Severity + Anomaly Timeline */}
            <div style={{ display: 'flex', gap: 20 }}>
              <SeverityDistribution />
              <AnomalyTimeline anomalies={recentAnomalies} />
            </div>
          </div>
        );

      case 'explorer':
        return <LogExplorer />;

      case 'search':
        return <SemanticSearch />;

      case 'alerts':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
            <AlertConfig />
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: 16 }}>Alert History</h2>
              <AlertHistory />
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <Layout
      currentPage={currentPage}
      onNavigate={setCurrentPage}
      connected={connected}
      timeRange={timeRange}
      onTimeRangeChange={setTimeRange}
      onRefresh={handleRefresh}
      collapsed={sidebarCollapsed}
      onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
    >
      {renderPage()}
    </Layout>
  );
}

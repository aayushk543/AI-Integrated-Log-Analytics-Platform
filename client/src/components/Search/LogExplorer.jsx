import React, { useState, useMemo } from 'react';
import { FileText, Filter, ChevronDown, ChevronUp, Search as SearchIcon, ExternalLink } from 'lucide-react';
import Card from '../shared/Card';
import Badge from '../shared/Badge';
import { formatTimestamp, formatFullTimestamp, truncateText } from '../../utils/formatters';

const SERVICES = ['api-gateway', 'auth-service', 'payment-service', 'order-service', 'notification-service', 'inventory-service'];

// Generate realistic mock logs
function generateMockLogs(count = 60) {
  const messages = {
    INFO: [
      'Request processed successfully — 200 OK in 145ms',
      'Cache hit for key=product:catalog:v2 ttl=3600',
      'User session created: session_id=sess_a8f2k1 user_id=u-4821',
      'Health check passed: db=ok redis=ok queue=ok',
      'Batch export completed: 12,847 records to S3',
      'WebSocket connection upgraded for client 192.168.1.42',
      'Middleware chain completed in 8ms [cors→helmet→auth→handler]',
      'Order #ORD-38291 fulfilled and shipped via FedEx',
      'Email notification queued: template=order_confirmation recipient=user@email.com',
    ],
    WARN: [
      'Response time exceeded threshold: 623ms > 500ms limit on /api/products',
      'Database connection pool at 85% capacity (17/20 connections)',
      'Retry attempt 2/3 for external payment gateway — timeout after 5000ms',
      'Deprecated API v1 endpoint called from client_id=mobile-app-2.1.0',
      'Memory usage at 78% of allocated heap — approaching GC threshold',
      'SSL certificate for *.internal.app expires in 14 days',
    ],
    ERROR: [
      'ECONNREFUSED: Failed to connect to payment-gateway:443',
      'Uncaught TypeError: Cannot read property "id" of undefined at OrderController.getById',
      'MongoServerError: E11000 duplicate key error collection: users index: email_1',
      'JWT verification failed: TokenExpiredError — token expired at 2024-03-15T08:00:00Z',
      'FATAL: Worker process exited with code 137 (OOMKilled)',
      'Redis cluster failover detected — switching to replica node-2',
    ],
    DEBUG: [
      'SQL query executed: SELECT * FROM orders WHERE status=$1 LIMIT 50 [time: 12ms]',
      'Redis SETEX session:u-4821 3600 {serialized_data}',
      'HTTP request: GET /api/v2/products?category=electronics&page=3',
    ],
    TRACE: [
      'Entering middleware: rateLimiter [req_id=req-f821a]',
      'Buffer flush: 847 bytes written to log stream',
    ],
  };

  const levels = ['INFO', 'INFO', 'INFO', 'INFO', 'INFO', 'WARN', 'WARN', 'ERROR', 'DEBUG', 'TRACE'];
  const logs = [];

  for (let i = 0; i < count; i++) {
    const level = levels[Math.floor(Math.random() * levels.length)];
    const msgs = messages[level] || messages.INFO;
    logs.push({
      _id: `log-${i}-${Math.random().toString(36).slice(2)}`,
      timestamp: new Date(Date.now() - i * 15000 - Math.random() * 10000).toISOString(),
      level,
      message: msgs[Math.floor(Math.random() * msgs.length)],
      metadata: {
        source: SERVICES[Math.floor(Math.random() * SERVICES.length)],
        service: SERVICES[Math.floor(Math.random() * SERVICES.length)],
        host: `node-${Math.floor(Math.random() * 5) + 1}`,
        environment: 'production',
      },
      traceId: `trace-${Math.random().toString(36).slice(2, 10)}`,
      structured: {
        request_id: `req-${Math.random().toString(36).slice(2, 8)}`,
        duration_ms: Math.floor(Math.random() * 500) + 10,
        status_code: level === 'ERROR' ? 500 : level === 'WARN' ? 429 : 200,
      },
    });
  }
  return logs;
}

export default function LogExplorer() {
  const mockLogs = useMemo(() => generateMockLogs(60), []);
  const [expandedRow, setExpandedRow] = useState(null);
  const [levelFilter, setLevelFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLogs = useMemo(() => {
    return mockLogs.filter((log) => {
      if (levelFilter && log.level !== levelFilter) return false;
      if (sourceFilter && log.metadata.source !== sourceFilter) return false;
      if (searchQuery && !log.message.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  }, [mockLogs, levelFilter, sourceFilter, searchQuery]);

  return (
    <div className="animate-fadeInUp" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Filter Bar */}
      <div className="glass-card" style={{ padding: '12px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Filter size={16} style={{ color: 'var(--text-muted)' }} />

          {/* Search */}
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <SearchIcon size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input className="input" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages..." style={{ paddingLeft: 32, fontSize: '0.8125rem', height: 36 }} />
          </div>

          {/* Level filter */}
          <select className="select" value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}
            style={{ width: 130, height: 36, fontSize: '0.8125rem' }}>
            <option value="">All Levels</option>
            {['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'].map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>

          {/* Source filter */}
          <select className="select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}
            style={{ width: 170, height: 36, fontSize: '0.8125rem' }}>
            <option value="">All Sources</option>
            {SERVICES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {filteredLogs.length} logs
          </span>
        </div>
      </div>

      {/* Log Table */}
      <div className="glass-card glass-card--no-hover" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 100 }}>Time</th>
                <th style={{ width: 80 }}>Level</th>
                <th style={{ width: 140 }}>Service</th>
                <th>Message</th>
                <th style={{ width: 110 }}>Trace ID</th>
                <th style={{ width: 50 }}></th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((log) => (
                <React.Fragment key={log._id}>
                  <tr className={`log-row log-row--${log.level}`}
                    onClick={() => setExpandedRow(expandedRow === log._id ? null : log._id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {formatTimestamp(log.timestamp)}
                    </td>
                    <td><Badge level={log.level} /></td>
                    <td style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {log.metadata.source}
                    </td>
                    <td className="log-message">{truncateText(log.message, 80)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
                      {log.traceId?.slice(0, 12)}
                    </td>
                    <td>
                      {expandedRow === log._id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </td>
                  </tr>

                  {/* Expanded row */}
                  {expandedRow === log._id && (
                    <tr>
                      <td colSpan={6} style={{ padding: 0, background: 'rgba(0,0,0,0.2)' }}>
                        <div style={{ padding: '16px 20px', animation: 'fadeInUp 200ms ease-out' }}>
                          <div style={{ display: 'flex', gap: 24, marginBottom: 12 }}>
                            <div>
                              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: 2 }}>TIMESTAMP</div>
                              <div style={{ fontSize: '0.8125rem', fontFamily: 'var(--font-mono)' }}>{formatFullTimestamp(log.timestamp)}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: 2 }}>HOST</div>
                              <div style={{ fontSize: '0.8125rem' }}>{log.metadata.host}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: 2 }}>ENVIRONMENT</div>
                              <div style={{ fontSize: '0.8125rem' }}>{log.metadata.environment}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: 2 }}>TRACE ID</div>
                              <div style={{ fontSize: '0.8125rem', fontFamily: 'var(--font-mono)' }}>{log.traceId}</div>
                            </div>
                          </div>

                          {/* Full message */}
                          <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: 4 }}>MESSAGE</div>
                          <div style={{
                            padding: 12, borderRadius: 'var(--radius-sm)',
                            background: 'rgba(0,0,0,0.3)',
                            fontFamily: 'var(--font-mono)', fontSize: '0.8125rem',
                            color: 'var(--text-secondary)', lineHeight: 1.5,
                            marginBottom: 12, wordBreak: 'break-all',
                          }}>
                            {log.message}
                          </div>

                          {/* Structured data */}
                          {log.structured && Object.keys(log.structured).length > 0 && (
                            <>
                              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: 4 }}>STRUCTURED DATA</div>
                              <pre style={{
                                padding: 12, borderRadius: 'var(--radius-sm)',
                                background: 'rgba(0,0,0,0.3)',
                                fontFamily: 'var(--font-mono)', fontSize: '0.75rem',
                                color: 'var(--accent-cyan)', lineHeight: 1.5,
                                margin: 0, overflow: 'auto',
                              }}>
                                {JSON.stringify(log.structured, null, 2)}
                              </pre>
                            </>
                          )}

                          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                            <button className="btn btn-ghost btn-sm">
                              <SearchIcon size={12} /> Find Similar
                            </button>
                            <button className="btn btn-ghost btn-sm">
                              <ExternalLink size={12} /> View Trace
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

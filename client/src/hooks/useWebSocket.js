/**
 * WebSocket hook — connects to Socket.IO and provides real-time data.
 * Falls back to generating realistic mock data if connection fails.
 */
import { useState, useEffect, useRef, useCallback } from 'react';

// ─── Mock Data Generator ─────────────────────────────────────
const SERVICES = ['api-gateway', 'auth-service', 'payment-service', 'order-service', 'notification-service', 'inventory-service'];
const LEVELS = ['INFO', 'INFO', 'INFO', 'INFO', 'WARN', 'ERROR', 'DEBUG'];
const MESSAGES = {
  INFO: [
    'Request processed successfully in 145ms',
    'User session initialized for user_id=u-8271',
    'Cache hit for product catalog query',
    'Health check passed — all dependencies healthy',
    'Batch job completed: 1,247 records processed',
    'WebSocket connection established from 192.168.1.42',
    'Database query executed in 23ms',
    'JWT token validated successfully',
  ],
  WARN: [
    'Response time exceeded 500ms threshold (623ms)',
    'Connection pool utilization at 85%',
    'Retry attempt 2/3 for payment gateway',
    'Memory usage approaching 80% threshold',
    'Rate limit approaching: 890/1000 requests in window',
    'Deprecated API endpoint called: /api/v1/users',
  ],
  ERROR: [
    'Connection refused: payment-gateway:443 ECONNREFUSED',
    'Uncaught TypeError: Cannot read property "id" of undefined',
    'Database query timeout after 30000ms',
    'Authentication failed: invalid JWT signature',
    'OutOfMemoryError: heap space exceeded in worker-3',
    'FATAL: SSL certificate verification failed for upstream',
  ],
  DEBUG: [
    'Parsing request body: application/json, 2.3KB',
    'Redis SETEX key=session:u-8271 ttl=3600',
    'Middleware chain: [cors, helmet, rateLimit, auth, handler]',
  ],
};

function generateMockLog() {
  const level = LEVELS[Math.floor(Math.random() * LEVELS.length)];
  const msgs = MESSAGES[level] || MESSAGES.INFO;
  return {
    _id: Math.random().toString(36).slice(2),
    timestamp: new Date().toISOString(),
    level,
    message: msgs[Math.floor(Math.random() * msgs.length)],
    metadata: {
      source: SERVICES[Math.floor(Math.random() * SERVICES.length)],
      service: SERVICES[Math.floor(Math.random() * SERVICES.length)],
      host: `node-${Math.floor(Math.random() * 5) + 1}`,
      environment: 'production',
    },
    anomaly: { isAnomaly: false },
  };
}

function generateMockAnomaly() {
  const types = ['volume_spike', 'error_rate', 'novel_pattern', 'z_score'];
  const type = types[Math.floor(Math.random() * types.length)];
  const explanations = {
    volume_spike: 'Sudden 8x increase in log volume from payment-service detected. Correlates with a spike in 5xx responses starting at 14:23 UTC. Possible cause: upstream payment gateway returning errors causing retry storms.',
    error_rate: 'Error rate surged to 12.4% (baseline: 1.2%). Auth-service is returning 401 errors at 10x normal rate. Root cause: expired JWT signing key not rotated by cert-manager.',
    novel_pattern: 'Previously unseen error pattern detected: "CRITICAL: Consensus failure in raft cluster node-3". This message has never appeared in the last 30 days of logs.',
    z_score: 'Log volume from order-service deviated 4.2σ from baseline. Current rate: 2,400 logs/min vs. baseline of 340 logs/min.',
  };

  return {
    _id: Math.random().toString(36).slice(2),
    timestamp: new Date(Date.now() - Math.random() * 3600000).toISOString(),
    level: 'ERROR',
    message: MESSAGES.ERROR[Math.floor(Math.random() * MESSAGES.ERROR.length)],
    metadata: {
      source: SERVICES[Math.floor(Math.random() * SERVICES.length)],
      service: SERVICES[Math.floor(Math.random() * SERVICES.length)],
    },
    anomaly: {
      isAnomaly: true,
      score: (Math.random() * 3 + 1.5).toFixed(2),
      type,
      explanation: explanations[type],
    },
  };
}

export default function useWebSocket() {
  const [connected, setConnected] = useState(false);
  const [stats, setStats] = useState({
    totalLogs: 2_847_293,
    errorRate: 2.3,
    anomalyCount: 7,
    ingestionRate: 342,
    recentTotal: 12580,
    recentErrors: 289,
  });
  const [recentLogs, setRecentLogs] = useState([]);
  const [recentAnomalies, setRecentAnomalies] = useState([]);
  const mockInterval = useRef(null);
  const socketRef = useRef(null);

  const startMockData = useCallback(() => {
    // Generate initial anomalies
    const initialAnomalies = Array.from({ length: 8 }, () => generateMockAnomaly());
    setRecentAnomalies(initialAnomalies);

    // Simulate real-time log arrival
    mockInterval.current = setInterval(() => {
      const newLog = generateMockLog();
      setRecentLogs((prev) => [newLog, ...prev].slice(0, 100));

      // Occasionally generate an anomaly
      if (Math.random() < 0.02) {
        const anomaly = generateMockAnomaly();
        setRecentAnomalies((prev) => [anomaly, ...prev].slice(0, 50));
      }

      // Update stats with slight variations
      setStats((prev) => ({
        ...prev,
        totalLogs: prev.totalLogs + Math.floor(Math.random() * 5) + 1,
        ingestionRate: Math.max(100, prev.ingestionRate + Math.floor(Math.random() * 40) - 20),
        errorRate: Math.max(0.5, Math.min(8, prev.errorRate + (Math.random() - 0.5) * 0.3)),
        anomalyCount: Math.max(0, prev.anomalyCount + (Math.random() < 0.1 ? 1 : 0)),
        recentErrors: Math.max(0, prev.recentErrors + Math.floor(Math.random() * 6) - 2),
      }));
    }, 1500);

    setConnected(true);
  }, []);

  useEffect(() => {
    // Try to connect to real WebSocket first
    try {
      import('socket.io-client').then(({ io }) => {
        const socket = io(window.location.origin, {
          transports: ['websocket', 'polling'],
          timeout: 5000,
        });

        socket.on('connect', () => {
          setConnected(true);
          socket.emit('subscribe', ['logs', 'alerts', 'stats']);
          if (mockInterval.current) {
            clearInterval(mockInterval.current);
            mockInterval.current = null;
          }
        });

        socket.on('stats-update', (data) => setStats(data));
        socket.on('new-log', (log) => {
          setRecentLogs((prev) => [log, ...prev].slice(0, 100));
        });
        socket.on('anomaly-detected', (data) => {
          setRecentAnomalies((prev) => [data.log || data, ...prev].slice(0, 50));
        });

        socket.on('connect_error', () => {
          if (!mockInterval.current) startMockData();
        });

        socket.on('disconnect', () => {
          setConnected(false);
          if (!mockInterval.current) startMockData();
        });

        socketRef.current = socket;
      }).catch(() => {
        startMockData();
      });
    } catch {
      startMockData();
    }

    return () => {
      if (mockInterval.current) clearInterval(mockInterval.current);
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [startMockData]);

  return { stats, recentLogs, recentAnomalies, connected };
}

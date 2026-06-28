/**
 * Log Analytics Platform — Server Entry Point
 *
 * Initializes Express, connects to MongoDB & Redis,
 * starts the processing pipeline, and serves the API.
 */
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { createServer } from 'http';

import { connectDatabase, closeDatabase } from './config/database.js';
import { getRedisClient, closeRedis, redisHealthCheck } from './config/redis.js';
import { mongoHealthCheck } from './config/database.js';
import { initializeSocketServer } from './websocket/socketServer.js';
import { startWorker, stopWorker, setSocketServer } from './pipeline/pipelineWorker.js';
import { closeQueue, getQueueStats } from './pipeline/ingestionQueue.js';
import { getBackpressureStatus } from './middleware/backpressure.js';

// Routes
import ingestionRoutes from './routes/ingestion.js';
import searchRoutes from './routes/search.js';
import analyticsRoutes from './routes/analytics.js';
import alertRoutes from './routes/alerts.js';

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ──────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.CORS_ORIGIN
    : ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Routes ─────────────────────────────────────────────────
app.use('/api/logs', ingestionRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/alerts', alertRoutes);

// ─── Health Check ───────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  const [mongo, redis] = await Promise.all([
    mongoHealthCheck(),
    redisHealthCheck(),
  ]);

  let queueStats = {};
  try {
    queueStats = await getQueueStats();
  } catch { /* queue not ready */ }

  const backpressure = getBackpressureStatus();
  const healthy = mongo.connected && redis.connected;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    services: {
      mongodb: mongo,
      redis: redis,
      queue: queueStats,
      backpressure,
    },
  });
});

// ─── Error Handler ──────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('[Server] Unhandled error:', err.message);
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found', path: req.path });
});

// ─── Startup ────────────────────────────────────────────────
async function start() {
  try {
    console.log('╔══════════════════════════════════════════════════╗');
    console.log('║   LogPulse — AI-Integrated Log Analytics        ║');
    console.log('╚══════════════════════════════════════════════════╝');

    // Connect to databases
    await connectDatabase();
    getRedisClient();

    // Create HTTP server
    const httpServer = createServer(app);

    // Initialize WebSocket
    const io = initializeSocketServer(httpServer);
    setSocketServer(io);

    // Start pipeline worker
    startWorker();

    // Start listening
    httpServer.listen(PORT, () => {
      console.log(`\n🚀 Server running on http://localhost:${PORT}`);
      console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
      console.log(`🔌 WebSocket: ws://localhost:${PORT}`);
      console.log(`📝 API Docs: POST /api/logs, GET /api/analytics/stats\n`);
    });

    // Graceful shutdown
    const shutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}, shutting down gracefully...`);
      stopWorker();
      await closeQueue();
      await closeRedis();
      await closeDatabase();
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('[Server] Failed to start:', err.message);
    process.exit(1);
  }
}

start();

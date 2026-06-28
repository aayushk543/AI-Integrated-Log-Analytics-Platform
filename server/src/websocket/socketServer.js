/**
 * Socket.IO WebSocket server for real-time log streaming
 * and anomaly/alert notifications.
 */
import { Server } from 'socket.io';
import { WEBSOCKET } from '../config/constants.js';
import Log from '../models/Log.js';

/**
 * Initialize Socket.IO server and attach to HTTP server.
 * @param {import('http').Server} httpServer
 * @returns {Server}
 */
export function initializeSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.NODE_ENV === 'production'
        ? false
        : ['http://localhost:5173', 'http://localhost:3000'],
      methods: ['GET', 'POST'],
    },
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  // ─── Main namespace ─────────────────────────────────────
  io.on('connection', (socket) => {
    console.log(`[WebSocket] Client connected: ${socket.id}`);

    // Subscribe to rooms
    socket.on('subscribe', (rooms) => {
      const validRooms = ['logs', 'alerts', 'stats'];
      const toJoin = Array.isArray(rooms) ? rooms : [rooms];

      for (const room of toJoin) {
        if (validRooms.includes(room)) {
          socket.join(room);
          console.log(`[WebSocket] ${socket.id} joined room: ${room}`);
        }
      }
    });

    // Unsubscribe from rooms
    socket.on('unsubscribe', (rooms) => {
      const toLeave = Array.isArray(rooms) ? rooms : [rooms];
      for (const room of toLeave) {
        socket.leave(room);
      }
    });

    // Subscribe to specific source filter
    socket.on('filter-source', (source) => {
      socket.data.sourceFilter = source;
    });

    socket.on('disconnect', (reason) => {
      console.log(`[WebSocket] Client disconnected: ${socket.id} (${reason})`);
    });
  });

  // ─── Periodic stats broadcast ───────────────────────────
  setInterval(async () => {
    try {
      const stats = await getRealtimeStats();
      io.to('stats').emit('stats-update', stats);
    } catch (err) {
      // Stats broadcast failure is non-fatal
    }
  }, WEBSOCKET.STATS_BROADCAST_INTERVAL_MS);

  console.log('[WebSocket] Server initialized');
  return io;
}

/**
 * Compute real-time statistics for dashboard broadcast.
 * @returns {Promise<Object>}
 */
async function getRealtimeStats() {
  const now = new Date();
  const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);
  const oneMinAgo = new Date(now.getTime() - 60 * 1000);

  const [totalLogs, recentLogs, recentErrors, recentAnomalies] = await Promise.all([
    Log.estimatedDocumentCount(),
    Log.countDocuments({ timestamp: { $gte: fiveMinAgo } }),
    Log.countDocuments({ timestamp: { $gte: fiveMinAgo }, level: { $in: ['ERROR', 'FATAL'] } }),
    Log.countDocuments({ timestamp: { $gte: fiveMinAgo }, 'anomaly.isAnomaly': true }),
  ]);

  const ingestionRate = await Log.countDocuments({ timestamp: { $gte: oneMinAgo } });

  return {
    totalLogs,
    recentLogs,
    errorRate: recentLogs > 0 ? recentErrors / recentLogs : 0,
    errorCount: recentErrors,
    anomalyCount: recentAnomalies,
    ingestionRate: Math.round(ingestionRate / 60), // logs/sec
    timestamp: now.toISOString(),
  };
}

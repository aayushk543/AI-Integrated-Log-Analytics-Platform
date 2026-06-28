/**
 * API service — Axios client for backend communication.
 */
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    console.error('[API]', err.response?.data?.error || err.message);
    throw err;
  }
);

// ─── Analytics ─────────────────────────────────────────────
export const fetchStats = () => api.get('/analytics/stats');
export const fetchLogVolume = (interval = '1m', from, to) =>
  api.get('/analytics/volume', { params: { interval, from, to } });
export const fetchErrorRate = (interval = '5m', from, to) =>
  api.get('/analytics/error-rate', { params: { interval, from, to } });
export const fetchSeverityDistribution = (from, to) =>
  api.get('/analytics/severity-distribution', { params: { from, to } });
export const fetchAnomalies = (page = 1, limit = 20) =>
  api.get('/analytics/anomalies', { params: { page, limit } });

// ─── Search ────────────────────────────────────────────────
export const semanticSearch = (query, k = 10, filters = {}) =>
  api.post('/search/semantic', { query, k, ...filters });
export const findSimilarLogs = (logId, k = 10) =>
  api.post('/search/similar', { logId, k });
export const searchLogs = (params) =>
  api.get('/search/text', { params });

// ─── Alerts ────────────────────────────────────────────────
export const fetchAlerts = () => api.get('/alerts');
export const createAlert = (data) => api.post('/alerts', data);
export const updateAlert = (id, data) => api.put(`/alerts/${id}`, data);
export const deleteAlert = (id) => api.delete(`/alerts/${id}`);
export const fetchAlertHistory = (page = 1, limit = 20) =>
  api.get('/alerts/history', { params: { page, limit } });
export const acknowledgeAlert = (id) => api.post(`/alerts/${id}/acknowledge`);
export const resolveAlert = (id) => api.post(`/alerts/${id}/resolve`);

// ─── Ingestion ─────────────────────────────────────────────
export const ingestLog = (logData) => api.post('/logs', logData);
export const ingestBulk = (logs) => api.post('/logs/bulk', logs);

export default api;

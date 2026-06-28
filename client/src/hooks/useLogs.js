import { useState, useCallback } from 'react';
import { searchLogs } from '../services/api.js';

export default function useLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });
  const [filters, setFilters] = useState({ level: '', source: '', q: '' });

  const fetchLogs = useCallback(async (params = {}) => {
    setLoading(true);
    try {
      const mergedParams = { ...filters, ...params, page: params.page || pagination.page };
      const data = await searchLogs(mergedParams);
      setLogs(data.logs || []);
      setPagination(data.pagination || pagination);
    } catch {
      // Use mock data on failure
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.page]);

  const setPage = (page) => {
    setPagination((p) => ({ ...p, page }));
    fetchLogs({ page });
  };

  const updateFilters = (newFilters) => {
    setFilters((f) => ({ ...f, ...newFilters }));
  };

  return { logs, loading, pagination, filters, fetchLogs, setPage, updateFilters };
}

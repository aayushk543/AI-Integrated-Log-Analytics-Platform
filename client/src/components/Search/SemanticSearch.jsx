import React, { useState } from 'react';
import { Sparkles, Search as SearchIcon, ArrowRight, Database } from 'lucide-react';
import Card from '../shared/Card';
import Badge from '../shared/Badge';
import Spinner from '../shared/Spinner';
import { formatTimestamp, truncateText } from '../../utils/formatters';

// Mock results for demo
const MOCK_RESULTS = [
  { _id: '1', similarity: 0.96, level: 'ERROR', message: 'Connection refused: payment-gateway:443 ECONNREFUSED', metadata: { service: 'payment-service' }, timestamp: new Date(Date.now() - 120000).toISOString() },
  { _id: '2', similarity: 0.91, level: 'ERROR', message: 'Connection timeout after 30000ms to payment-gateway:443', metadata: { service: 'order-service' }, timestamp: new Date(Date.now() - 340000).toISOString() },
  { _id: '3', similarity: 0.87, level: 'WARN', message: 'Retry attempt 3/3 for payment gateway connection', metadata: { service: 'payment-service' }, timestamp: new Date(Date.now() - 180000).toISOString() },
  { _id: '4', similarity: 0.82, level: 'ERROR', message: 'ECONNREFUSED: connect to upstream payment-api.internal:8443', metadata: { service: 'api-gateway' }, timestamp: new Date(Date.now() - 900000).toISOString() },
  { _id: '5', similarity: 0.76, level: 'ERROR', message: 'Circuit breaker OPEN for payment-service after 5 consecutive failures', metadata: { service: 'api-gateway' }, timestamp: new Date(Date.now() - 600000).toISOString() },
  { _id: '6', similarity: 0.71, level: 'WARN', message: 'Payment webhook delivery failed: connection reset by peer', metadata: { service: 'notification-service' }, timestamp: new Date(Date.now() - 1800000).toISOString() },
];

export default function SemanticSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setHasSearched(true);

    // Simulate API call
    await new Promise((r) => setTimeout(r, 800));
    setResults(MOCK_RESULTS);
    setLoading(false);
  };

  return (
    <div className="animate-fadeInUp" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Search Header */}
      <div style={{
        textAlign: 'center', padding: '40px 20px 20px',
      }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 10,
          padding: '8px 20px', borderRadius: 'var(--radius-full)',
          background: 'var(--accent-purple-subtle)',
          color: 'var(--accent-purple)', fontSize: '0.8125rem', fontWeight: 600,
          marginBottom: 16,
        }}>
          <Sparkles size={14} /> Powered by Vector Search
        </div>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: 8 }}>
          Semantic Log Search
        </h2>
        <p style={{ color: 'var(--text-muted)', maxWidth: 500, margin: '0 auto' }}>
          Find logs by meaning, not just keywords. Search using natural language and our AI will find semantically similar entries.
        </p>
      </div>

      {/* Search Input */}
      <div style={{ maxWidth: 700, margin: '0 auto', width: '100%' }}>
        <div style={{
          display: 'flex', gap: 12,
          background: 'var(--bg-card)', border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-lg)', padding: 8,
          transition: 'border-color var(--transition-fast)',
        }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <SearchIcon size={18} style={{
              position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }} />
            <input
              className="input search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder='Find logs similar to "connection refused payment gateway"...'
              style={{ border: 'none', background: 'transparent', paddingLeft: 44, fontSize: '0.9375rem' }}
            />
          </div>
          <button onClick={handleSearch} className="btn btn-primary" disabled={loading || !query.trim()}
            style={{ borderRadius: 'var(--radius-md)', padding: '10px 24px' }}>
            {loading ? <Spinner size={16} /> : <><Sparkles size={16} /> Search</>}
          </button>
        </div>
      </div>

      {/* Results */}
      {loading && (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spinner size={40} text="Generating embeddings and searching vector space..." />
        </div>
      )}

      {!loading && hasSearched && results.length === 0 && (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
          <Database size={40} style={{ marginBottom: 12, opacity: 0.3 }} />
          <div>No similar logs found. Try a different query.</div>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div style={{ maxWidth: 800, margin: '0 auto', width: '100%' }}>
          <div style={{
            fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: 12,
          }}>
            {results.length} similar logs found
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {results.map((result, i) => (
              <div key={result._id} className="glass-card" style={{
                padding: '16px 20px',
                animation: `fadeInUp ${300 + i * 80}ms ease-out both`,
                cursor: 'pointer',
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <Badge level={result.level} />
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {result.metadata?.service}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>·</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {formatTimestamp(result.timestamp)}
                      </span>
                    </div>
                    <div style={{
                      fontFamily: 'var(--font-mono)', fontSize: '0.8125rem',
                      color: 'var(--text-secondary)', lineHeight: 1.5,
                    }}>
                      {result.message}
                    </div>
                  </div>

                  {/* Similarity score */}
                  <div style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    flexShrink: 0,
                  }}>
                    <div style={{
                      fontSize: '1.125rem', fontWeight: 800,
                      color: result.similarity > 0.9 ? 'var(--accent-green)' : result.similarity > 0.8 ? 'var(--accent-blue)' : 'var(--accent-amber)',
                    }}>
                      {Math.round(result.similarity * 100)}%
                    </div>
                    <div style={{ fontSize: '0.625rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      match
                    </div>
                    {/* Similarity bar */}
                    <div style={{
                      width: 48, height: 4, borderRadius: 2,
                      background: 'rgba(255,255,255,0.06)', marginTop: 6,
                      overflow: 'hidden',
                    }}>
                      <div style={{
                        width: `${result.similarity * 100}%`, height: '100%',
                        borderRadius: 2,
                        background: result.similarity > 0.9 ? 'var(--accent-green)' : result.similarity > 0.8 ? 'var(--accent-blue)' : 'var(--accent-amber)',
                        transition: 'width 0.6s ease-out',
                      }} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state — no search yet */}
      {!hasSearched && (
        <div style={{ textAlign: 'center', padding: '20px 0 60px', color: 'var(--text-muted)' }}>
          <div style={{ fontSize: '0.875rem', marginBottom: 12 }}>Try searching for:</div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
            {['connection timeout', 'authentication failed', 'out of memory', 'database error'].map((q) => (
              <button key={q} className="btn btn-secondary btn-sm"
                onClick={() => { setQuery(q); }}
                style={{ fontSize: '0.8125rem' }}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

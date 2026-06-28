# LogPulse — AI-Integrated Log Analytics Platform

A production-grade log analytics platform built with **React + Node.js + MongoDB + Vector Search + LLM API**. Ingests structured logs at high volume, detects anomalies using statistical baselines + LLM explanations, and provides semantic vector search for finding similar log entries.

## 🏗️ Architecture

```
┌─────────────┐     ┌──────────────────┐     ┌────────────────┐
│  Log Agents  │────▶│  Ingestion API   │────▶│  Bull Queue    │
│  / SDKs      │     │  (Rate Limited)  │     │  (Redis)       │
└─────────────┘     └──────────────────┘     └───────┬────────┘
                                                      │
                    ┌──────────────────────────────────┼────────┐
                    │         Pipeline Worker          │        │
                    │  ┌──────────┐  ┌──────────────┐  │        │
                    │  │ Embedding │  │   Anomaly    │  │        │
                    │  │ Service   │  │  Detection   │──┼──▶ LLM │
                    │  │ (OpenAI)  │  │ (Statistical)│  │  Explainer
                    │  └────┬─────┘  └──────────────┘  │        │
                    └───────┼──────────────────────────┘        │
                            │                                    │
                    ┌───────▼────────┐     ┌──────────────────┐ │
                    │  MongoDB       │     │  HNSW Vector     │ │
                    │  Time-Series   │     │  Index           │ │
                    └───────┬────────┘     └──────────────────┘ │
                            │                                    │
                    ┌───────▼────────────────────────────────────┘
                    │  React Dashboard (Vite + Recharts)
                    │  Real-time via Socket.IO
                    └───────────────────────────────────
```

## ✨ Key Features

- **Rate-Limited Ingestion API** — Token bucket rate limiter + backpressure handling with hysteresis
- **Processing Pipeline** — Bull queue with multi-stage processing: validate → embed → detect → explain → store
- **Anomaly Detection** — Z-score, rate spike, error rate, and novel pattern detection against rolling baselines
- **LLM Explanations** — GPT-4o-mini generates root cause hypotheses and remediation steps
- **Vector Search** — Hand-rolled HNSW index or MongoDB Atlas Vector Search (strategy pattern)
- **Semantic Search UI** — "Find logs similar to this error" powered by cosine similarity
- **Real-time Dashboard** — WebSocket-powered charts, gauges, and anomaly timeline
- **Alert System** — Configurable rules with webhook and in-app notifications

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- MongoDB 7.0+ (or Docker)
- Redis 7+ (or Docker)
- OpenAI API key (optional — gracefully degrades without it)

### Option 1: Docker Compose (Recommended)

```bash
cd log-analytics-platform

# Set your OpenAI key (optional)
export OPENAI_API_KEY=sk-your-key-here

# Start all services
docker-compose up -d

# Seed sample data
node scripts/seed-logs.js --count=10000
```

### Option 2: Manual Setup

```bash
# Terminal 1: Start MongoDB & Redis (if not using Docker)
mongod --dbpath /data/db
redis-server

# Terminal 2: Start Backend
cd server
cp .env.example .env
# Edit .env with your configuration
npm install
npm run dev

# Terminal 3: Start Frontend
cd client
npm install
npm run dev

# Terminal 4: Seed data (optional)
node scripts/seed-logs.js --count=5000
```

### Access

| Service | URL |
|---------|-----|
| Dashboard | http://localhost:5173 |
| API Server | http://localhost:3001 |
| Health Check | http://localhost:3001/api/health |

## 📡 API Endpoints

### Ingestion
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/logs` | Ingest single log entry |
| POST | `/api/logs/bulk` | Ingest batch (up to 1000) |
| GET | `/api/logs/queue-stats` | Queue health metrics |

### Search
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/search/semantic` | AI-powered semantic search |
| POST | `/api/search/similar` | Find similar logs by ID |
| GET | `/api/search/text` | Filtered text search |

### Analytics
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/analytics/volume` | Log volume time-series |
| GET | `/api/analytics/error-rate` | Error rate over time |
| GET | `/api/analytics/severity-distribution` | Severity breakdown |
| GET | `/api/analytics/anomalies` | Detected anomalies |
| GET | `/api/analytics/stats` | KPI dashboard stats |

### Alerts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/api/alerts` | List/Create alert rules |
| PUT/DELETE | `/api/alerts/:id` | Update/Delete alert |
| GET | `/api/alerts/history` | Alert trigger history |
| POST | `/api/alerts/:id/acknowledge` | Acknowledge alert |
| POST | `/api/alerts/:id/resolve` | Resolve alert |

## 🧠 HNSW Vector Index

The platform includes a **hand-rolled HNSW** (Hierarchical Navigable Small World) graph implementation for approximate nearest neighbor search. Key parameters:

- **M** = 16 (max connections per layer)
- **efConstruction** = 200 (build-time search width)
- **efSearch** = 50 (query-time search width)
- **Distance metric**: Cosine similarity
- **Persistence**: Chunked serialization to MongoDB

## 📊 Log Format

```json
{
  "timestamp": "2024-03-15T14:23:00.000Z",
  "level": "ERROR",
  "message": "Connection refused: payment-gateway:443",
  "source": "api-gateway",
  "service": "api-gateway",
  "host": "gw-node-1",
  "environment": "production",
  "structured": {
    "request_id": "req-a8f2k1",
    "duration_ms": 30000,
    "status_code": 503
  },
  "traceId": "trace-x8f2a1b3c4"
}
```

## 🛡️ Rate Limiting & Backpressure

- **Rate Limiter**: Redis-backed sliding window — 1000 req/min per API key
- **Backpressure**: Hysteresis-based queue depth monitoring
  - High water mark: 50K jobs → 503 responses
  - Low water mark: 10K jobs → resume accepting
- **Headers**: `X-RateLimit-Remaining`, `X-Backpressure-Status`, `Retry-After`

## 📝 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Recharts, Socket.IO, Lucide |
| Backend | Node.js, Express, Bull Queue |
| Database | MongoDB 7.0 (Time-Series Collections) |
| Cache/Queue | Redis 7 |
| AI | OpenAI (text-embedding-3-small, GPT-4o-mini) |
| Vector Search | Hand-rolled HNSW / Atlas Vector Search |
| Infrastructure | Docker Compose |

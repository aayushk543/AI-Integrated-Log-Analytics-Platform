/**
 * Seed script — generates realistic log data and ingests via the API.
 * Usage: node scripts/seed-logs.js [--count=10000] [--rate=100]
 */

const BASE_URL = process.env.API_URL || 'http://localhost:3001';

const SERVICES = [
  { source: 'api-gateway', service: 'api-gateway', host: 'gw-node-1' },
  { source: 'auth-service', service: 'auth-service', host: 'auth-node-1' },
  { source: 'payment-service', service: 'payment-service', host: 'pay-node-1' },
  { source: 'order-service', service: 'order-service', host: 'order-node-1' },
  { source: 'notification-service', service: 'notification-service', host: 'notif-node-1' },
  { source: 'inventory-service', service: 'inventory-service', host: 'inv-node-1' },
];

const LOG_TEMPLATES = {
  INFO: [
    'Request processed: {method} {path} — {status} in {duration}ms',
    'User session created: session_id={session_id} user_id={user_id}',
    'Cache hit for key={cache_key} ttl={ttl}s',
    'Health check passed — all {dep_count} dependencies healthy',
    'Batch job completed: {record_count} records processed in {duration}ms',
    'Database query executed in {duration}ms: {query}',
    'JWT token validated for user {user_id}',
    'WebSocket connection established from {ip}',
    'Outbound HTTP request: {method} {url} — {status} in {duration}ms',
  ],
  WARN: [
    'Response time {duration}ms exceeded {threshold}ms threshold on {path}',
    'Connection pool utilization at {percentage}% ({used}/{total} connections)',
    'Retry attempt {attempt}/3 for {target} — {reason}',
    'Memory usage at {percentage}% of allocated heap ({used_mb}MB/{total_mb}MB)',
    'Rate limit approaching: {current}/{limit} requests in window',
    'Deprecated API endpoint called: {path} by client {client_id}',
    'SSL certificate for {domain} expires in {days} days',
  ],
  ERROR: [
    'ECONNREFUSED: connect to {target}:{port}',
    'TypeError: Cannot read property "{prop}" of undefined at {location}',
    'MongoServerError: E11000 duplicate key error collection: {collection}',
    'JWT verification failed: {reason}',
    'Worker process exited with code {exit_code} ({signal})',
    'Query timeout after {duration}ms on {collection}',
    'FATAL: SSL certificate verification failed for {domain}',
    'OutOfMemoryError: heap space exceeded in {worker}',
    'Circuit breaker OPEN for {target} after {count} consecutive failures',
  ],
  DEBUG: [
    'SQL query: {query} [time: {duration}ms, rows: {rows}]',
    'Redis {command} {key} ttl={ttl}',
    'HTTP middleware chain: [{middlewares}]',
    'Request body parsed: {content_type}, {size}',
  ],
};

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateLog(baseTimestamp) {
  const levels = ['INFO', 'INFO', 'INFO', 'INFO', 'INFO', 'INFO', 'WARN', 'WARN', 'ERROR', 'DEBUG'];
  const level = randomChoice(levels);
  const service = randomChoice(SERVICES);
  const templates = LOG_TEMPLATES[level];
  let message = randomChoice(templates);

  // Fill in template variables
  const vars = {
    method: randomChoice(['GET', 'POST', 'PUT', 'DELETE']),
    path: randomChoice(['/api/users', '/api/orders', '/api/products', '/api/auth/login', '/api/payments']),
    status: level === 'ERROR' ? randomChoice([500, 502, 503]) : level === 'WARN' ? 429 : 200,
    duration: randomInt(5, level === 'WARN' ? 2000 : 500),
    session_id: `sess_${Math.random().toString(36).slice(2, 10)}`,
    user_id: `u-${randomInt(1000, 9999)}`,
    cache_key: `product:${randomInt(100, 999)}:v2`,
    ttl: randomChoice([300, 600, 3600]),
    dep_count: randomInt(3, 8),
    record_count: randomInt(100, 50000).toLocaleString(),
    query: randomChoice(['SELECT * FROM orders', 'UPDATE inventory SET stock=$1', 'INSERT INTO logs']),
    ip: `192.168.${randomInt(1, 10)}.${randomInt(1, 254)}`,
    url: `https://api.${randomChoice(['stripe', 'twilio', 'sendgrid'])}.com/v1/${randomChoice(['charges', 'messages', 'mail'])}`,
    threshold: randomChoice([200, 500, 1000]),
    percentage: randomInt(70, 95),
    used: randomInt(15, 19),
    total: 20,
    attempt: randomInt(1, 3),
    target: randomChoice(['payment-gateway', 'auth-provider', 'email-service', 'redis-cluster']),
    reason: randomChoice(['timeout', 'connection reset', 'ECONNREFUSED', '503 Service Unavailable']),
    used_mb: randomInt(400, 750),
    total_mb: 1024,
    current: randomInt(800, 990),
    limit: 1000,
    client_id: `mobile-app-${randomChoice(['2.1.0', '2.0.5', '1.9.3'])}`,
    domain: `*.${randomChoice(['internal.app', 'api.example.com'])}`,
    days: randomInt(3, 30),
    port: randomChoice([443, 5432, 6379, 8080]),
    prop: randomChoice(['id', 'email', 'status', 'orderId']),
    location: `${randomChoice(['OrderController', 'AuthMiddleware', 'PaymentService'])}.${randomChoice(['getById', 'validate', 'process'])}`,
    collection: randomChoice(['users', 'orders', 'products']),
    exit_code: randomChoice([1, 137, 139]),
    signal: randomChoice(['OOMKilled', 'SIGSEGV', 'SIGTERM']),
    worker: `worker-${randomInt(1, 8)}`,
    count: randomInt(3, 10),
    rows: randomInt(0, 500),
    command: randomChoice(['SETEX', 'GET', 'DEL', 'HSET']),
    key: `session:u-${randomInt(1000, 9999)}`,
    middlewares: 'cors, helmet, rateLimit, auth, handler',
    content_type: 'application/json',
    size: `${(Math.random() * 10).toFixed(1)}KB`,
  };

  for (const [key, value] of Object.entries(vars)) {
    message = message.replace(`{${key}}`, value);
  }

  return {
    timestamp: new Date(baseTimestamp + randomInt(0, 60000)).toISOString(),
    source: service.source,
    service: service.service,
    host: service.host,
    environment: 'production',
    level,
    message,
    structured: {
      request_id: `req-${Math.random().toString(36).slice(2, 8)}`,
      duration_ms: vars.duration,
      status_code: vars.status,
    },
    traceId: `trace-${Math.random().toString(36).slice(2, 14)}`,
  };
}

async function seed() {
  const args = process.argv.slice(2);
  const countArg = args.find((a) => a.startsWith('--count='));
  const rateArg = args.find((a) => a.startsWith('--rate='));
  const totalCount = countArg ? parseInt(countArg.split('=')[1]) : 5000;
  const batchSize = rateArg ? parseInt(rateArg.split('=')[1]) : 500;

  console.log(`\n🌱 Seeding ${totalCount.toLocaleString()} logs in batches of ${batchSize}...\n`);

  let ingested = 0;
  const startTime = Date.now();

  // Spread logs over the last 24 hours
  const timeWindow = 24 * 60 * 60 * 1000;

  while (ingested < totalCount) {
    const count = Math.min(batchSize, totalCount - ingested);
    const batch = [];

    for (let i = 0; i < count; i++) {
      const baseTime = Date.now() - Math.random() * timeWindow;
      batch.push(generateLog(baseTime));
    }

    try {
      const response = await fetch(`${BASE_URL}/api/logs/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });

      const result = await response.json();

      if (response.status === 503) {
        console.log('⏳ Backpressure active, waiting 5s...');
        await new Promise((r) => setTimeout(r, 5000));
        continue;
      }

      if (response.status === 429) {
        const retryAfter = parseInt(response.headers.get('Retry-After') || '5');
        console.log(`⏳ Rate limited, waiting ${retryAfter}s...`);
        await new Promise((r) => setTimeout(r, retryAfter * 1000));
        continue;
      }

      ingested += result.accepted || count;
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const rate = Math.round(ingested / (elapsed || 1));
      const progress = ((ingested / totalCount) * 100).toFixed(1);

      process.stdout.write(`\r  📊 Progress: ${progress}% | ${ingested.toLocaleString()}/${totalCount.toLocaleString()} logs | ${rate} logs/s | ${elapsed}s elapsed`);
    } catch (err) {
      console.error(`\n❌ Error: ${err.message}. Retrying in 2s...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n\n✅ Seeding complete! ${ingested.toLocaleString()} logs in ${totalTime}s (${Math.round(ingested / totalTime)} logs/s)\n`);
}

seed().catch(console.error);

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '8080', 10);
const BUILD_DIR = path.join(__dirname, 'build');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
};

// ==================== Privacy-First Soft-Launch Telemetry Ingestion ====================

const MAX_METRICS_BODY_BYTES = 8 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_PER_IP = 120;
const rateBuckets = new Map();

const ALLOWED_PAGES = new Set([
  'timer_idle',
  'timer_focus',
  'analytics',
  'settings',
  'tasks',
  'brew_menu',
  'loyalty_card',
  'command_palette',
  'profile',
  'sign_in',
]);

const ALLOWED_FEATURES = new Set([
  'timer_start',
  'timer_complete',
  'timer_reset',
  'preset_change',
  'custom_time_set',
  'drink_pick',
  'loyalty_view',
  'task_add',
  'task_complete',
  'quick_capture',
  'command_palette',
  'pip_open',
  'standup_copy',
  'ambience_use',
  'music_toggle',
  'scene_change',
  'sign_in_prompt',
  'analytics_view',
]);

const ALLOWED_EVENT_TYPES = new Set(['visit', 'page_time', 'feature']);
const ALLOWED_VIEWPORTS = new Set(['mobile', 'tablet', 'desktop']);
const ALLOWED_AUTH_STATES = new Set(['guest', 'signed_in']);
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_HOST_RE = /^[a-zA-Z0-9.-]{1,120}$/;

const isRateLimited = (ip) => {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
        rateBuckets.delete(key);
      }
    }
  }
  const current = rateBuckets.get(ip);
  if (!current || now - current.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateBuckets.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > RATE_LIMIT_MAX_PER_IP;
};

const sanitizeMetricEvent = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  if (!ALLOWED_EVENT_TYPES.has(raw.type)) return null;

  const event = {
    severity: 'INFO',
    logType: 'caffeination_metric',
    eventType: raw.type,
    visitorId: typeof raw.visitorId === 'string' && SAFE_ID_RE.test(raw.visitorId) ? raw.visitorId : 'anon',
    sessionId: typeof raw.sessionId === 'string' && SAFE_ID_RE.test(raw.sessionId) ? raw.sessionId : 'session',
    authState: ALLOWED_AUTH_STATES.has(raw.authState) ? raw.authState : 'guest',
    viewport: ALLOWED_VIEWPORTS.has(raw.viewport) ? raw.viewport : 'desktop',
    ts: typeof raw.ts === 'number' && Number.isFinite(raw.ts) ? Math.round(raw.ts) : Date.now(),
  };

  if (raw.type === 'visit') {
    if (typeof raw.referrerHost === 'string' && SAFE_HOST_RE.test(raw.referrerHost)) {
      event.referrerHost = raw.referrerHost;
    }
    return event;
  }

  if (raw.type === 'page_time') {
    if (!ALLOWED_PAGES.has(raw.page)) return null;
    const secs = typeof raw.durationSeconds === 'number' && Number.isFinite(raw.durationSeconds)
      ? Math.round(raw.durationSeconds)
      : 0;
    if (secs < 1 || secs > 14400) return null;
    event.page = raw.page;
    event.durationSeconds = secs;
    return event;
  }

  if (raw.type === 'feature') {
    if (!ALLOWED_FEATURES.has(raw.feature)) return null;
    const count = typeof raw.count === 'number' && Number.isFinite(raw.count)
      ? Math.max(1, Math.min(100, Math.round(raw.count)))
      : 1;
    event.feature = raw.feature;
    event.count = count;
    return event;
  }

  return null;
};

const handleMetricsIngest = (req, res) => {
  const clientIp = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
    .toString()
    .split(',')[0]
    .trim();

  if (isRateLimited(clientIp)) {
    res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'rate_limited' }));
    return;
  }

  let bodyBytes = 0;
  const chunks = [];
  let aborted = false;

  req.on('data', (chunk) => {
    bodyBytes += chunk.length;
    if (bodyBytes > MAX_METRICS_BODY_BYTES) {
      aborted = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'payload_too_large' }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (aborted) return;
    try {
      const rawText = Buffer.concat(chunks).toString('utf8');
      const parsed = JSON.parse(rawText);
      const events = Array.isArray(parsed?.events)
        ? parsed.events.slice(0, 30)
        : parsed && typeof parsed === 'object'
          ? [parsed]
          : [];

      for (const item of events) {
        const clean = sanitizeMetricEvent(item);
        if (clean) {
          // Structured JSON stdout is automatically indexed by Google Cloud Logging
          console.log(JSON.stringify(clean));
        }
      }
      res.writeHead(204);
      res.end();
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid_json' }));
    }
  });
};

const serveFile = (res, filePath, cacheControl) => {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    };
    if (cacheControl) {
      headers['Cache-Control'] = cacheControl;
    }
    res.writeHead(200, headers);
    res.end(content);
  });
};

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (pathname === '/api/metrics') {
    if (req.method === 'POST') {
      handleMetricsIngest(req, res);
      return;
    }
    res.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'method_not_allowed' }));
    return;
  }

  // Prevent path traversal outside build/
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const candidate = path.join(BUILD_DIR, safePath);

  if (candidate.startsWith(BUILD_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    const isImmutableStatic = pathname.startsWith('/static/');
    const isServiceWorker = pathname === '/sw.js';
    const cacheHeader = isServiceWorker
      ? 'no-cache'
      : isImmutableStatic
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600';
    serveFile(res, candidate, cacheHeader);
    return;
  }

  // SPA fallback to index.html
  serveFile(res, path.join(BUILD_DIR, 'index.html'), 'no-cache');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Caffeination static server listening on port ${PORT}`);
});

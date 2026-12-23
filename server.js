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

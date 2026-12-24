'use strict';

const fs = require('fs');
const path = require('path');
const { resolveAllowlist, isAllowlisted } = require('./allowlist');
const { getAdminServices, loadPublicFirebaseConfig } = require('./firebaseAdmin');
const { createAdminService } = require('./service');

const ADMIN_UI_DIR = path.join(__dirname, '..', 'admin-ui');
const MAX_ADMIN_BODY_BYTES = 16 * 1024;
const ADMIN_RATE_LIMIT_WINDOW_MS = 60_000;
const ADMIN_RATE_LIMIT_MAX = 60;
const adminRateBuckets = new Map();

const json = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
};

const getClientIp = (req) =>
  (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
    .toString()
    .split(',')[0]
    .trim();

const checkAdminRateLimit = (ip) => {
  const now = Date.now();
  const current = adminRateBuckets.get(ip);
  if (!current || now - current.windowStart > ADMIN_RATE_LIMIT_WINDOW_MS) {
    adminRateBuckets.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > ADMIN_RATE_LIMIT_MAX;
};

const readJsonBody = (req, maxBytes) =>
  new Promise((resolve, reject) => {
    let bodyBytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bodyBytes += chunk.length;
      if (bodyBytes > maxBytes) {
        reject(Object.assign(new Error('payload_too_large'), { status: 413, code: 'payload_too_large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const rawText = Buffer.concat(chunks).toString('utf8');
        resolve(rawText ? JSON.parse(rawText) : {});
      } catch {
        reject(Object.assign(new Error('invalid_json'), { status: 400, code: 'invalid_json' }));
      }
    });
    req.on('error', reject);
  });

const readBearerToken = (req) => {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
};

const serveAdminUiFile = (res, fileName, contentType) => {
  const filePath = path.join(ADMIN_UI_DIR, fileName);
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(content);
  });
};

const getAllowlist = () => resolveAllowlist(process.env.ADMIN_ALLOWLIST);

const authenticateAdmin = async (req, services) => {
  const token = readBearerToken(req);
  if (!token) {
    const err = new Error('Sign in required.');
    err.status = 401;
    err.code = 'unauthenticated';
    throw err;
  }
  if (!services.configured || !services.auth) {
    const err = new Error('Admin Firebase credentials are not configured.');
    err.status = 503;
    err.code = 'admin_not_configured';
    throw err;
  }

  let decoded;
  try {
    decoded = await services.auth.verifyIdToken(token);
  } catch {
    const err = new Error('Sign in required.');
    err.status = 401;
    err.code = 'unauthenticated';
    throw err;
  }

  const identity = {
    uid: decoded.uid,
    email: decoded.email || null,
    emailVerified: decoded.email_verified !== false,
  };
  const allowlist = getAllowlist();
  if (!isAllowlisted(allowlist, identity)) {
    const err = new Error('This account is not allowed to use the admin backoffice.');
    err.status = 403;
    err.code = 'forbidden';
    throw err;
  }
  return identity;
};

const matchAdminApi = (pathname) => {
  if (pathname === '/api/admin/status') return { name: 'status' };
  if (pathname === '/api/admin/public-config') return { name: 'public-config' };
  if (pathname === '/api/admin/me') return { name: 'me' };
  if (pathname === '/api/admin/metrics') return { name: 'metrics' };
  if (pathname === '/api/admin/users') return { name: 'lookup' };

  let match = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (match) return { name: 'user', uid: decodeURIComponent(match[1]) };

  match = pathname.match(/^\/api\/admin\/users\/([^/]+)\/profile$/);
  if (match) return { name: 'profile', uid: decodeURIComponent(match[1]) };

  match = pathname.match(/^\/api\/admin\/users\/([^/]+)\/preferences$/);
  if (match) return { name: 'preferences', uid: decodeURIComponent(match[1]) };

  match = pathname.match(/^\/api\/admin\/users\/([^/]+)\/loyalty$/);
  if (match) return { name: 'loyalty', uid: decodeURIComponent(match[1]) };

  match = pathname.match(/^\/api\/admin\/users\/([^/]+)\/todos\/([^/]+)$/);
  if (match) {
    return {
      name: 'todo',
      uid: decodeURIComponent(match[1]),
      todoId: decodeURIComponent(match[2]),
    };
  }

  match = pathname.match(/^\/api\/admin\/users\/([^/]+)\/sessions\/([^/]+)$/);
  if (match) {
    return {
      name: 'session',
      uid: decodeURIComponent(match[1]),
      sessionId: decodeURIComponent(match[2]),
    };
  }

  return null;
};

const handleAdminRequest = async (req, res, pathname, searchParams, deps = {}) => {
  const isAdminUi =
    pathname === '/admin' ||
    pathname === '/admin/' ||
    pathname === '/admin/admin.js' ||
    pathname === '/admin/admin.css';
  const apiMatch = pathname.startsWith('/api/admin') ? matchAdminApi(pathname) : null;
  if (!isAdminUi && !apiMatch) return false;

  if (isAdminUi) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      json(res, 405, { error: 'method_not_allowed' });
      return true;
    }
    if (pathname === '/admin/admin.js') {
      serveAdminUiFile(res, 'admin.js', 'application/javascript; charset=utf-8');
      return true;
    }
    if (pathname === '/admin/admin.css') {
      serveAdminUiFile(res, 'admin.css', 'text/css; charset=utf-8');
      return true;
    }
    serveAdminUiFile(res, 'index.html', 'text/html; charset=utf-8');
    return true;
  }

  if (checkAdminRateLimit(getClientIp(req))) {
    json(res, 429, { error: 'rate_limited' });
    return true;
  }

  const services = deps.services || getAdminServices();
  const allowlist = getAllowlist();

  try {
    if (apiMatch.name === 'status') {
      if (req.method !== 'GET') {
        json(res, 405, { error: 'method_not_allowed' });
        return true;
      }
      json(res, 200, {
        adminApiConfigured: Boolean(services.configured),
        allowlistConfigured: allowlist.configured,
        publicConfigAvailable: Boolean(
          (services.publicConfig && services.publicConfig.apiKey) || loadPublicFirebaseConfig().apiKey
        ),
      });
      return true;
    }

    if (apiMatch.name === 'public-config') {
      if (req.method !== 'GET') {
        json(res, 405, { error: 'method_not_allowed' });
        return true;
      }
      const publicConfig = services.publicConfig || loadPublicFirebaseConfig();
      json(res, 200, {
        apiKey: publicConfig.apiKey,
        authDomain: publicConfig.authDomain,
        projectId: publicConfig.projectId,
        appId: publicConfig.appId,
      });
      return true;
    }

    const admin = await authenticateAdmin(req, services);
    const service =
      deps.service ||
      createAdminService({
        auth: services.auth,
        db: services.db,
      });

    if (apiMatch.name === 'me') {
      if (req.method !== 'GET') {
        json(res, 405, { error: 'method_not_allowed' });
        return true;
      }
      json(res, 200, { uid: admin.uid, email: admin.email });
      return true;
    }

    if (apiMatch.name === 'metrics') {
      if (req.method !== 'GET') {
        json(res, 405, { error: 'method_not_allowed' });
        return true;
      }
      const rawDays = (searchParams && searchParams.get('days')) || '14';
      const metrics = await service.getActivityMetrics({ days: rawDays }, admin);
      json(res, 200, metrics);
      return true;
    }

    if (apiMatch.name === 'lookup') {
      if (req.method !== 'GET') {
        json(res, 405, { error: 'method_not_allowed' });
        return true;
      }
      const query = ((searchParams && searchParams.get('q')) || '').trim();
      if (!query) {
        const limit = searchParams && searchParams.get('limit');
        const pageToken = (searchParams && searchParams.get('pageToken')) || undefined;
        const list = await service.listUsers({ limit: limit ? Number(limit) : 25, pageToken }, admin);
        json(res, 200, list);
        return true;
      }
      const result = await service.lookupUser(query, admin);
      json(res, 200, result);
      return true;
    }

    if (apiMatch.name === 'user') {
      if (req.method !== 'GET') {
        json(res, 405, { error: 'method_not_allowed' });
        return true;
      }
      const result = await service.lookupUser(apiMatch.uid, admin);
      json(res, 200, result);
      return true;
    }

    if (req.method !== 'PATCH') {
      json(res, 405, { error: 'method_not_allowed' });
      return true;
    }

    const body = await readJsonBody(req, MAX_ADMIN_BODY_BYTES);
    if (apiMatch.name === 'profile') {
      json(res, 200, await service.correctProfile(apiMatch.uid, body, admin));
      return true;
    }
    if (apiMatch.name === 'preferences') {
      json(res, 200, await service.correctPreferences(apiMatch.uid, body, admin));
      return true;
    }
    if (apiMatch.name === 'loyalty') {
      json(res, 200, await service.correctLoyalty(apiMatch.uid, body, admin));
      return true;
    }
    if (apiMatch.name === 'todo') {
      json(res, 200, await service.correctTodo(apiMatch.uid, apiMatch.todoId, body, admin));
      return true;
    }
    if (apiMatch.name === 'session') {
      json(res, 200, await service.correctSession(apiMatch.uid, apiMatch.sessionId, body, admin));
      return true;
    }

    json(res, 404, { error: 'not_found' });
    return true;
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) {
      console.error(
        JSON.stringify({
          severity: 'ERROR',
          logType: 'caffeination_admin_error',
          code: err.code || 'admin_error',
          message: err.message || String(err),
        })
      );
    }
    json(res, status, {
      error: err.code || 'admin_error',
      message: status >= 500 ? 'Admin request failed.' : err.message,
    });
    return true;
  }
};

module.exports = {
  handleAdminRequest,
  authenticateAdmin,
  matchAdminApi,
};

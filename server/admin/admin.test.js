'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { DEFAULT_ADMIN_EMAIL, parseAllowlist, resolveAllowlist, isAllowlisted } = require('./allowlist');
const { applyLoyaltyPatch, applyPreferencesPatch, applyTodoPatch } = require('./sanitize');
const { createAdminService } = require('./service');
const { handleAdminRequest } = require('./http');

const makeDoc = (data) => ({
  exists: data != null,
  data: () => data,
});

const createFakeDb = (seed) => {
  const store = JSON.parse(JSON.stringify(seed));
  const audits = [];

  const collectionApi = (path) => ({
    doc: (id) => docApi(`${path}/${id}`),
    add: async (row) => {
      audits.push(row);
      return { id: `audit-${audits.length}` };
    },
    get: async () => {
      const prefix = `${path}/`;
      const docs = Object.keys(store)
        .filter((key) => key.startsWith(prefix) && key.slice(prefix.length).indexOf('/') === -1)
        .map((key) => ({ data: () => store[key] }));
      return { docs };
    },
  });

  const docApi = (path) => ({
    get: async () => makeDoc(store[path] || null),
    set: async (value) => {
      store[path] = value;
    },
    collection: (name) => collectionApi(`${path}/${name}`),
  });

  return {
    store,
    audits,
    collection: (name) => collectionApi(name),
  };
};

describe('admin allowlist', () => {
  it('denies everyone when ADMIN_ALLOWLIST is empty', () => {
    const allowlist = parseAllowlist('');
    assert.equal(allowlist.configured, false);
    assert.equal(isAllowlisted(allowlist, { uid: 'abc', email: 'owner@example.com', emailVerified: true }), false);
  });

  it('treats the default owner email as allowed when ADMIN_ALLOWLIST is unset', () => {
    const allowlist = resolveAllowlist(undefined);
    assert.equal(allowlist.configured, true);
    assert.equal(
      isAllowlisted(allowlist, { uid: 'other', email: DEFAULT_ADMIN_EMAIL, emailVerified: true }),
      true
    );
    assert.equal(
      isAllowlisted(allowlist, { uid: 'other', email: 'other@example.com', emailVerified: true }),
      false
    );
  });

  it('matches a configured email or uid and rejects other accounts', () => {
    const allowlist = parseAllowlist('Owner@Example.com, uid-mark-1');
    assert.equal(isAllowlisted(allowlist, { uid: 'other', email: 'owner@example.com', emailVerified: true }), true);
    assert.equal(isAllowlisted(allowlist, { uid: 'uid-mark-1', email: 'other@example.com', emailVerified: true }), true);
    assert.equal(isAllowlisted(allowlist, { uid: 'other', email: 'other@example.com', emailVerified: true }), false);
    assert.equal(isAllowlisted(allowlist, { uid: 'other', email: 'owner@example.com', emailVerified: false }), false);
  });
});

describe('admin corrections bump updatedAt', () => {
  it('bumps preference and loyalty timestamps', () => {
    const profile = {
      uid: 'user-1',
      displayName: 'Pat',
      tagline: '',
      timezone: 'UTC',
      createdAt: 10,
      updatedAt: 10,
      preferences: { customTimeSeconds: 1500, updatedAt: 10 },
      stats: { longestStreak: 0, totalFocusSeconds: 0, totalSessions: 0, updatedAt: 10 },
      loyalty: { totalStamps: 12, completedCards: 1, selectedDrinkId: 'espresso', claimedOrderKeys: [], updatedAt: 10 },
    };
    const prefs = applyPreferencesPatch(profile, { customTimeSeconds: 1800 }, 50);
    const loyalty = applyLoyaltyPatch(profile, { totalStamps: 7 }, 60);
    assert.equal(prefs.updatedAt, 50);
    assert.equal(prefs.preferences.updatedAt, 50);
    assert.equal(prefs.preferences.customTimeSeconds, 1800);
    assert.equal(loyalty.updatedAt, 60);
    assert.equal(loyalty.loyalty.updatedAt, 60);
    assert.equal(loyalty.loyalty.totalStamps, 7);
    assert.equal(loyalty.loyalty.completedCards, 0);
  });

  it('bumps todo updatedAt and keeps createdAt', () => {
    const next = applyTodoPatch(
      { id: 't1', text: 'Old', completed: false, createdAt: 5, updatedAt: 5, order: 5 },
      { text: 'Fixed', completed: true },
      't1',
      99
    );
    assert.equal(next.createdAt, 5);
    assert.equal(next.updatedAt, 99);
    assert.equal(next.text, 'Fixed');
    assert.equal(next.completed, true);
  });
});

describe('admin service lookup and audit', () => {
  it('looks up by email, writes an audit row, and records a loyalty correction', async () => {
    const db = createFakeDb({
      'users/user-1': {
        uid: 'user-1',
        displayName: 'Pat',
        tagline: '',
        timezone: 'UTC',
        createdAt: 10,
        updatedAt: 10,
        preferences: {
          customTimeSeconds: 1500,
          dailyGoalMinutes: 120,
          darkMode: false,
          coffeeShopImageId: 'coffee-shop-1',
          selectedSongIndex: 0,
          musicVolume: 0.3,
          musicMuted: false,
          ambientVolumes: { rain: 0, cafe: 0, vinyl: 0, fireplace: 0 },
          chimeType: 'bell',
          cycleSettings: { sessionsPerCycle: 4, autoStartBreaks: false, autoStartFocus: false },
          showProgressCup: true,
          ambientLighting: false,
          wakeLockEnabled: true,
          updatedAt: 10,
        },
        stats: { longestStreak: 1, totalFocusSeconds: 60, totalSessions: 1, updatedAt: 10 },
        loyalty: {
          totalStamps: 12,
          completedCards: 1,
          selectedDrinkId: 'espresso',
          claimedOrderKeys: [],
          updatedAt: 10,
        },
      },
      'users/user-1/todos/todo-1': {
        id: 'todo-1',
        text: 'Write notes',
        completed: false,
        createdAt: 11,
        updatedAt: 11,
        order: 11,
      },
    });
    const auth = {
      getUserByEmail: async (email) => {
        assert.equal(email, 'pat@example.com');
        return { uid: 'user-1', email, emailVerified: true, metadata: {} };
      },
      getUser: async (uid) => ({ uid, email: 'pat@example.com', emailVerified: true, metadata: {} }),
    };
    const service = createAdminService({ auth, db, now: () => 1234 });
    const admin = { uid: 'admin-1', email: 'admin@example.com' };

    const found = await service.lookupUser('pat@example.com', admin);
    assert.equal(found.auth.uid, 'user-1');
    assert.equal(found.todos.length, 1);
    assert.equal(db.audits[0].action, 'lookup_user');

    const next = await service.correctLoyalty('user-1', { totalStamps: 7 }, admin);
    assert.equal(next.loyalty.totalStamps, 7);
    assert.equal(next.loyalty.completedCards, 0);
    assert.equal(next.loyalty.updatedAt, 1234);
    assert.equal(db.store['users/user-1'].loyalty.totalStamps, 7);
    assert.equal(db.audits[1].action, 'correct_loyalty');
    assert.equal(db.audits[1].before.totalStamps, 12);
    assert.equal(db.audits[1].after.totalStamps, 7);
  });

  it('falls back to Firestore users collection when Firebase Auth returns insufficient-permission', async () => {
    const db = createFakeDb({
      'users/user-1': {
        uid: 'user-1',
        email: 'pat@example.com',
        displayName: 'Pat',
        createdAt: 1000,
        updatedAt: 5000,
        stats: { totalSessions: 4 },
        loyalty: { totalStamps: 9 },
      },
      'users/user-2': {
        uid: 'user-2',
        email: 'sam@example.com',
        displayName: 'Sam',
        createdAt: 2000,
        updatedAt: 9000,
        stats: { totalSessions: 1 },
        loyalty: { totalStamps: 2 },
      },
    });
    const permErr = Object.assign(new Error('insufficient permission'), { code: 'auth/insufficient-permission' });
    const auth = {
      listUsers: async () => { throw permErr; },
      getUserByEmail: async () => { throw permErr; },
      getUser: async () => { throw permErr; },
    };
    const service = createAdminService({ auth, db, now: () => 1234 });
    const admin = { uid: 'admin-1', email: 'admin@example.com' };

    const page1 = await service.listUsers({ limit: 1 }, admin);
    assert.equal(page1.source, 'firestore');
    assert.equal(page1.users.length, 1);
    assert.equal(page1.users[0].uid, 'user-2');
    assert.equal(page1.nextPageToken, 'fs:1');

    const page2 = await service.listUsers({ limit: 1, pageToken: page1.nextPageToken }, admin);
    assert.equal(page2.users.length, 1);
    assert.equal(page2.users[0].uid, 'user-1');
    assert.equal(page2.nextPageToken, null);

    const byEmail = await service.lookupUser('PAT@example.com', admin);
    assert.equal(byEmail.auth.uid, 'user-1');
    assert.equal(byEmail.profile.displayName, 'Pat');
  });

  it('aggregates user activity metrics across usageMetrics and dailySummaries', async () => {
    const fixedNow = Date.UTC(2026, 11, 24, 18, 0, 0); // 2026-12-24
    const db = createFakeDb({
      'users/user-1': {
        uid: 'user-1',
        email: 'pat@example.com',
        displayName: 'Pat',
        createdAt: fixedNow - 2 * 86400000,
        updatedAt: fixedNow,
        stats: { totalSessions: 5, totalFocusSeconds: 7500 },
        loyalty: { totalStamps: 8, selectedDrinkId: 'espresso' },
      },
      'users/user-2': {
        uid: 'user-2',
        email: 'sam@example.com',
        displayName: 'Sam',
        createdAt: fixedNow - 20 * 86400000,
        updatedAt: fixedNow - 5 * 86400000,
        stats: { totalSessions: 2, totalFocusSeconds: 3000 },
        loyalty: { totalStamps: 3, selectedDrinkId: 'matcha-latte' },
      },
      'users/user-1/usageMetrics/2026-12-24': {
        dateKey: '2026-12-24',
        visits: 3,
        totalActiveSeconds: 1800,
        pageSeconds: { timer_focus: 1500, analytics: 300 },
        featureCounts: { timer_start: 4, pip_open: 2 },
        updatedAt: fixedNow,
      },
      'users/user-2/usageMetrics/2026-12-19': {
        dateKey: '2026-12-19',
        visits: 2,
        totalActiveSeconds: 900,
        pageSeconds: { timer_focus: 900 },
        featureCounts: { timer_start: 2, command_palette: 1 },
        updatedAt: fixedNow - 5 * 86400000,
      },
      'users/user-1/dailySummaries/2026-12-24': {
        dateKey: '2026-12-24',
        focusSeconds: 1500,
        sessionCount: 1,
        tasksCompleted: 3,
        updatedAt: fixedNow,
      },
    });
    const service = createAdminService({ auth: {}, db, now: () => fixedNow });
    const admin = { uid: 'admin-1', email: 'admin@example.com' };

    const metrics = await service.getActivityMetrics({ days: 7 }, admin);
    assert.equal(metrics.windowDays, 7);
    assert.equal(metrics.summary.totalUsers, 2);
    assert.equal(metrics.summary.newUsersInWindow, 1);
    assert.equal(metrics.summary.dau, 1);
    assert.equal(metrics.summary.wau, 2);
    assert.equal(metrics.summary.mau, 2);
    assert.equal(metrics.summary.totalVisits, 5);
    assert.equal(metrics.summary.totalActiveSeconds, 2700);
    assert.equal(metrics.summary.totalFocusSeconds, 1500);
    assert.equal(metrics.summary.totalSessions, 1);
    assert.equal(metrics.summary.totalTasksCompleted, 3);
    assert.equal(metrics.summary.totalStamps, 11);
    assert.equal(metrics.dailyTrend.length, 7);
    assert.equal(metrics.featureBreakdown[0].feature, 'timer_start');
    assert.equal(metrics.featureBreakdown[0].count, 6);
    assert.equal(metrics.pageBreakdown[0].page, 'timer_focus');
    assert.equal(metrics.pageBreakdown[0].seconds, 2400);
    assert.equal(db.audits[0].action, 'view_metrics');
  });
});

describe('admin HTTP access control', () => {
  let server;
  let port;
  const originalAllowlist = process.env.ADMIN_ALLOWLIST;

  const request = (method, path, { token, body } = {}) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method,
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
        },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null });
          });
        }
      );
      req.on('error', reject);
      if (body) req.write(JSON.stringify(body));
      req.end();
    });

  before(async () => {
    process.env.ADMIN_ALLOWLIST = 'owner@example.com';
    const db = createFakeDb({
      'users/user-1': {
        uid: 'user-1',
        displayName: 'Pat',
        tagline: '',
        timezone: 'UTC',
        createdAt: 10,
        updatedAt: 10,
        preferences: { customTimeSeconds: 1500, updatedAt: 10 },
        stats: { longestStreak: 0, totalFocusSeconds: 0, totalSessions: 0, updatedAt: 10 },
      },
    });
    const services = {
      configured: true,
      publicConfig: { apiKey: 'public-web-key', authDomain: 'example.firebaseapp.com', projectId: 'demo', appId: 'app' },
      db,
      auth: {
        verifyIdToken: async (token) => {
          if (token === 'owner-token') {
            return { uid: 'admin-1', email: 'owner@example.com', email_verified: true };
          }
          if (token === 'other-token') {
            return { uid: 'user-2', email: 'other@example.com', email_verified: true };
          }
          throw new Error('bad token');
        },
        getUser: async (uid) => ({ uid, email: 'pat@example.com', emailVerified: true, metadata: {} }),
        getUserByEmail: async () => {
          throw Object.assign(new Error('missing'), { code: 'auth/user-not-found' });
        },
        listUsers: async () => ({
          users: [
            {
              uid: 'user-1',
              email: 'pat@example.com',
              displayName: 'Pat',
              emailVerified: true,
              providerData: [{ providerId: 'google.com' }],
              metadata: {
                creationTime: '2026-12-20T00:00:00Z',
                lastSignInTime: '2026-12-23T12:00:00Z',
              },
            },
            {
              uid: 'user-2',
              email: 'gh@example.com',
              displayName: 'Octo',
              emailVerified: true,
              providerData: [{ providerId: 'github.com' }],
              metadata: {
                creationTime: '2026-12-22T00:00:00Z',
                lastSignInTime: '2026-12-24T01:00:00Z',
              },
            },
          ],
          pageToken: 'next-page-1',
        }),
      },
    };

    server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      handleAdminRequest(req, res, url.pathname, url.searchParams, { services });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  after(async () => {
    process.env.ADMIN_ALLOWLIST = originalAllowlist;
    await new Promise((resolve) => server.close(resolve));
  });

  it('serves the admin page and rejects unauthenticated API calls', async () => {
    const page = await new Promise((resolve, reject) => {
      http.get({ hostname: '127.0.0.1', port, path: '/admin' }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
      }).on('error', reject);
    });
    assert.equal(page.status, 200);
    assert.match(page.text, /Admin backoffice/);

    const unauth = await request('GET', '/api/admin/me');
    assert.equal(unauth.status, 401);

    const unauthList = await request('GET', '/api/admin/users');
    assert.equal(unauthList.status, 401);
  });

  it('rejects a signed-in account that is not on the allowlist', async () => {
    const denied = await request('GET', '/api/admin/me', { token: 'other-token' });
    assert.equal(denied.status, 403);
    assert.equal(denied.body.error, 'forbidden');

    const deniedList = await request('GET', '/api/admin/users', { token: 'other-token' });
    assert.equal(deniedList.status, 403);
  });

  it('lets the allowlisted owner list signed-up users and look up a user by UID', async () => {
    const me = await request('GET', '/api/admin/me', { token: 'owner-token' });
    assert.equal(me.status, 200);
    assert.equal(me.body.email, 'owner@example.com');

    const listed = await request('GET', '/api/admin/users?limit=10', { token: 'owner-token' });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.users.length, 2);
    // Most recent sign-in first
    assert.equal(listed.body.users[0].uid, 'user-2');
    assert.deepEqual(listed.body.users[0].providers, ['github.com']);
    assert.equal(listed.body.users[0].hasProfile, false);
    assert.equal(listed.body.users[1].uid, 'user-1');
    assert.equal(listed.body.users[1].hasProfile, true);
    assert.equal(listed.body.users[1].profileDisplayName, 'Pat');
    assert.equal(listed.body.nextPageToken, 'next-page-1');

    const lookup = await request('GET', '/api/admin/users?q=user-1', { token: 'owner-token' });
    assert.equal(lookup.status, 200);
    assert.equal(lookup.body.auth.uid, 'user-1');
    assert.equal(lookup.body.profile.displayName, 'Pat');
  });
});

describe('firebaseAdmin credentials detection', () => {
  it('treats Cloud Run K_SERVICE as configured for ADC', () => {
    const { hasAdminCredentials } = require('./firebaseAdmin');
    const prevService = process.env.K_SERVICE;
    const prevJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const prevGac = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    try {
      delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
      delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
      delete process.env.K_SERVICE;
      assert.equal(hasAdminCredentials(), false);
      process.env.K_SERVICE = 'caffeination';
      assert.equal(hasAdminCredentials(), true);
    } finally {
      if (prevService === undefined) delete process.env.K_SERVICE;
      else process.env.K_SERVICE = prevService;
      if (prevJson === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
      else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevJson;
      if (prevGac === undefined) delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
      else process.env.GOOGLE_APPLICATION_CREDENTIALS = prevGac;
    }
  });
});


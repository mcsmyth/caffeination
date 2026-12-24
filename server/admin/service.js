'use strict';

const { isEmailQuery, sanitizeProfileDoc, applyProfilePatch, applyPreferencesPatch, applyLoyaltyPatch, applyTodoPatch, applySessionPatch } = require('./sanitize');

const AUDIT_COLLECTION = 'adminAudit';

const httpError = (status, error, message) => {
  const err = new Error(message || error);
  err.status = status;
  err.code = error;
  return err;
};

const serializeAuthUser = (user) => ({
  uid: user.uid,
  email: user.email || null,
  emailVerified: Boolean(user.emailVerified),
  displayName: user.displayName || null,
  providers: Array.isArray(user.providerData)
    ? user.providerData.map((p) => p && p.providerId).filter(Boolean)
    : [],
  disabled: Boolean(user.disabled),
  createdAt: user.metadata && user.metadata.creationTime ? user.metadata.creationTime : null,
  lastSignInAt: user.metadata && user.metadata.lastSignInTime ? user.metadata.lastSignInTime : null,
});

const parseTimestampMs = (value) => {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
};

const isAuthPermissionError = (err) => {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return (
    code === 'auth/insufficient-permission' ||
    code === 'auth/internal-error' ||
    /insufficient permission/i.test(msg) ||
    /PERMISSION_DENIED/i.test(msg)
  );
};

const serializeFirestoreUserSummary = (uid, profile) => ({
  uid,
  email: (profile && profile.email) || null,
  emailVerified: Boolean(profile && profile.email),
  displayName: (profile && profile.displayName) || null,
  providers: [],
  disabled: false,
  createdAt: profile && profile.createdAt ? new Date(profile.createdAt).toISOString() : null,
  lastSignInAt: profile && profile.updatedAt ? new Date(profile.updatedAt).toISOString() : null,
});

const createAdminService = ({ auth, db, now = () => Date.now() }) => {
  const writeAudit = async ({ admin, targetUid, action, path, before, after }) => {
    const row = {
      at: now(),
      adminUid: admin.uid,
      adminEmail: admin.email || null,
      targetUid,
      action,
      path,
      before: before === undefined ? null : before,
      after: after === undefined ? null : after,
    };
    await db.collection(AUDIT_COLLECTION).add(row);
    console.log(
      JSON.stringify({
        severity: 'INFO',
        logType: 'caffeination_admin_audit',
        ...row,
      })
    );
    return row;
  };

  const lookupFirestoreUser = async (trimmed) => {
    if (isEmailQuery(trimmed)) {
      const targetEmail = trimmed.toLowerCase();
      const snap = await db.collection('users').get();
      for (const doc of snap.docs) {
        const data = doc.data();
        const docEmail = data && typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
        if (docEmail === targetEmail) {
          const uid = (data && data.uid) || doc.id;
          return serializeFirestoreUserSummary(uid, data);
        }
      }
      throw httpError(404, 'user_not_found', 'No signed-in user matched that email or UID.');
    }

    const snap = await db.collection('users').doc(trimmed).get();
    if (!snap.exists) {
      throw httpError(404, 'user_not_found', 'No signed-in user matched that email or UID.');
    }
    return serializeFirestoreUserSummary(trimmed, snap.data());
  };

  const lookupAuthUser = async (query) => {
    const trimmed = String(query || '').trim();
    if (!trimmed) throw httpError(400, 'query_required', 'Enter an email or Firebase UID.');
    try {
      const authUser = isEmailQuery(trimmed)
        ? await auth.getUserByEmail(trimmed)
        : await auth.getUser(trimmed);
      return serializeAuthUser(authUser);
    } catch (err) {
      if (err && (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-uid')) {
        throw httpError(404, 'user_not_found', 'No signed-in user matched that email or UID.');
      }
      if (isAuthPermissionError(err)) {
        return lookupFirestoreUser(trimmed);
      }
      throw err;
    }
  };

  const loadUserRecord = async (uid) => {
    const userRef = db.collection('users').doc(uid);
    const [profileSnap, todosSnap, sessionsSnap] = await Promise.all([
      userRef.get(),
      userRef.collection('todos').get(),
      userRef.collection('sessions').get(),
    ]);

    return {
      profile: profileSnap.exists ? profileSnap.data() : null,
      todos: todosSnap.docs.map((doc) => doc.data()),
      sessions: sessionsSnap.docs.map((doc) => doc.data()),
    };
  };

  const listUsersFromFirestore = async (safeLimit, cleanToken, admin) => {
    const snap = await db.collection('users').get();
    const all = snap.docs
      .map((doc) => {
        const profile = doc.data() || {};
        const uid = profile.uid || doc.id;
        return {
          ...serializeFirestoreUserSummary(uid, profile),
          hasProfile: true,
          profileDisplayName: profile.displayName || null,
          totalSessions: profile.stats ? Number(profile.stats.totalSessions || 0) : 0,
          totalStamps: profile.loyalty ? Number(profile.loyalty.totalStamps || 0) : 0,
          profileUpdatedAt: profile.updatedAt || null,
        };
      })
      .sort((a, b) => {
        const aRecent = parseTimestampMs(a.lastSignInAt) || parseTimestampMs(a.createdAt);
        const bRecent = parseTimestampMs(b.lastSignInAt) || parseTimestampMs(b.createdAt);
        return bRecent - aRecent;
      });

    const offset = cleanToken && /^fs:(\d+)$/.test(cleanToken) ? Number(cleanToken.slice(3)) : 0;
    const page = all.slice(offset, offset + safeLimit);
    const nextPageToken = offset + safeLimit < all.length ? `fs:${offset + safeLimit}` : null;

    await writeAudit({
      admin,
      targetUid: null,
      action: 'list_users',
      path: 'users',
      before: null,
      after: { count: page.length, limit: safeLimit, hasPageToken: Boolean(cleanToken), source: 'firestore' },
    });

    return {
      users: page,
      nextPageToken,
      source: 'firestore',
    };
  };

  const listUsers = async ({ limit = 25, pageToken } = {}, admin) => {
    const parsedLimit = Number(limit);
    const safeLimit = Number.isFinite(parsedLimit)
      ? Math.max(1, Math.min(100, Math.round(parsedLimit)))
      : 25;
    const cleanToken = typeof pageToken === 'string' && pageToken.trim() ? pageToken.trim() : undefined;

    if (cleanToken && cleanToken.startsWith('fs:')) {
      return listUsersFromFirestore(safeLimit, cleanToken, admin);
    }

    let result;
    try {
      result = await auth.listUsers(safeLimit, cleanToken);
    } catch (err) {
      if (isAuthPermissionError(err)) {
        return listUsersFromFirestore(safeLimit, cleanToken, admin);
      }
      throw err;
    }

    const rawUsers = Array.isArray(result && result.users) ? result.users : [];

    const enriched = await Promise.all(
      rawUsers.map(async (authUser) => {
        const serialized = serializeAuthUser(authUser);
        let profile = null;
        try {
          const snap = await db.collection('users').doc(authUser.uid).get();
          if (snap && snap.exists) profile = snap.data();
        } catch {
          profile = null;
        }
        return {
          ...serialized,
          hasProfile: Boolean(profile),
          profileDisplayName: profile && profile.displayName ? profile.displayName : null,
          totalSessions: profile && profile.stats ? Number(profile.stats.totalSessions || 0) : 0,
          totalStamps: profile && profile.loyalty ? Number(profile.loyalty.totalStamps || 0) : 0,
          profileUpdatedAt: profile && profile.updatedAt ? profile.updatedAt : null,
        };
      })
    );

    enriched.sort((a, b) => {
      const aRecent = parseTimestampMs(a.lastSignInAt) || parseTimestampMs(a.createdAt);
      const bRecent = parseTimestampMs(b.lastSignInAt) || parseTimestampMs(b.createdAt);
      return bRecent - aRecent;
    });

    await writeAudit({
      admin,
      targetUid: null,
      action: 'list_users',
      path: 'users',
      before: null,
      after: { count: enriched.length, limit: safeLimit, hasPageToken: Boolean(cleanToken), source: 'auth' },
    });

    return {
      users: enriched,
      nextPageToken: (result && result.pageToken) || null,
      source: 'auth',
    };
  };

  const lookupUser = async (query, admin) => {
    const authSummary = await lookupAuthUser(query);
    const record = await loadUserRecord(authSummary.uid);
    await writeAudit({
      admin,
      targetUid: authSummary.uid,
      action: 'lookup_user',
      path: `users/${authSummary.uid}`,
      before: null,
      after: { query: String(query).trim() },
    });
    return {
      auth: authSummary,
      ...record,
    };
  };

  const requireProfile = async (uid) => {
    const snap = await db.collection('users').doc(uid).get();
    if (!snap.exists) {
      throw httpError(404, 'profile_not_found', 'This signed-in user has no cloud profile yet.');
    }
    return sanitizeProfileDoc(snap.data(), uid, now());
  };

  const correctProfile = async (uid, patch, admin) => {
    const current = await requireProfile(uid);
    const next = applyProfilePatch(current, patch || {}, now());
    await db.collection('users').doc(uid).set(next);
    await writeAudit({
      admin,
      targetUid: uid,
      action: 'correct_profile',
      path: `users/${uid}`,
      before: {
        displayName: current.displayName,
        tagline: current.tagline,
        timezone: current.timezone,
        updatedAt: current.updatedAt,
      },
      after: {
        displayName: next.displayName,
        tagline: next.tagline,
        timezone: next.timezone,
        updatedAt: next.updatedAt,
      },
    });
    return next;
  };

  const correctPreferences = async (uid, patch, admin) => {
    const current = await requireProfile(uid);
    const next = applyPreferencesPatch(current, patch || {}, now());
    await db.collection('users').doc(uid).set(next);
    await writeAudit({
      admin,
      targetUid: uid,
      action: 'correct_preferences',
      path: `users/${uid}`,
      before: current.preferences,
      after: next.preferences,
    });
    return next;
  };

  const correctLoyalty = async (uid, patch, admin) => {
    const current = await requireProfile(uid);
    const next = applyLoyaltyPatch(current, patch || {}, now());
    await db.collection('users').doc(uid).set(next);
    await writeAudit({
      admin,
      targetUid: uid,
      action: 'correct_loyalty',
      path: `users/${uid}`,
      before: current.loyalty || null,
      after: next.loyalty,
    });
    return next;
  };

  const correctTodo = async (uid, todoId, patch, admin) => {
    const ref = db.collection('users').doc(uid).collection('todos').doc(todoId);
    const snap = await ref.get();
    if (!snap.exists) throw httpError(404, 'todo_not_found', 'That todo was not found.');
    const current = snap.data();
    const next = applyTodoPatch(current, patch || {}, todoId, now());
    await ref.set(next);
    await writeAudit({
      admin,
      targetUid: uid,
      action: 'correct_todo',
      path: `users/${uid}/todos/${todoId}`,
      before: current,
      after: next,
    });
    return next;
  };

  const correctSession = async (uid, sessionId, patch, admin) => {
    const ref = db.collection('users').doc(uid).collection('sessions').doc(sessionId);
    const snap = await ref.get();
    if (!snap.exists) throw httpError(404, 'session_not_found', 'That session was not found.');
    const current = snap.data();
    const next = applySessionPatch(current, patch || {}, sessionId, now());
    await ref.set(next);
    await writeAudit({
      admin,
      targetUid: uid,
      action: 'correct_session',
      path: `users/${uid}/sessions/${sessionId}`,
      before: current,
      after: next,
    });
    return next;
  };

  return {
    listUsers,
    lookupUser,
    correctProfile,
    correctPreferences,
    correctLoyalty,
    correctTodo,
    correctSession,
  };
};

module.exports = {
  AUDIT_COLLECTION,
  createAdminService,
  httpError,
};

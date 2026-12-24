'use strict';

const SCENE_IDS = ['coffee-shop-1', 'coffee-shop-2', 'matcha-shop-1'];
const CHIME_TYPES = ['bell', 'marimba', 'gong', 'none'];
const DRINK_IDS = [
  'pour-over',
  'espresso',
  'matcha-latte',
  'strawberry-milk',
  'cold-brew',
  'honey-cortado',
];
const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const MAX_SONG_INDEX = 50;
const STAMPS_PER_CARD = 10;

const clampNumber = (value, min, max, fallback) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
};

const clampInt = (value, min, max, fallback) =>
  Math.round(clampNumber(value, min, max, fallback));

const asBool = (value, fallback) => (typeof value === 'boolean' ? value : fallback);

const sanitizeDisplayName = (value, fallback) => {
  const text = typeof value === 'string' ? value.trim().slice(0, 100) : '';
  return text || fallback || 'Coffee Focus User';
};

const sanitizeTagline = (value) => (typeof value === 'string' ? value.trim().slice(0, 160) : '');

const sanitizeTimezone = (value, fallback) => {
  const text = typeof value === 'string' ? value.trim().slice(0, 100) : '';
  return text || fallback || 'UTC';
};

const sanitizePreferences = (input, fallbackUpdatedAt) => {
  const src = input && typeof input === 'object' ? input : {};
  const ambient = src.ambientVolumes && typeof src.ambientVolumes === 'object' ? src.ambientVolumes : {};
  const cycle = src.cycleSettings && typeof src.cycleSettings === 'object' ? src.cycleSettings : {};
  const scene = SCENE_IDS.includes(src.coffeeShopImageId) ? src.coffeeShopImageId : 'coffee-shop-1';
  const chime = CHIME_TYPES.includes(src.chimeType) ? src.chimeType : 'bell';

  return {
    customTimeSeconds: clampInt(src.customTimeSeconds, 60, 14400, 1500),
    dailyGoalMinutes: clampInt(src.dailyGoalMinutes, 15, 480, 120),
    darkMode: Boolean(src.darkMode),
    coffeeShopImageId: scene,
    selectedSongIndex: clampInt(src.selectedSongIndex, 0, MAX_SONG_INDEX, 0),
    musicVolume: Number(clampNumber(src.musicVolume, 0, 1, 0.3).toFixed(4)),
    musicMuted: Boolean(src.musicMuted),
    ambientVolumes: {
      rain: Number(clampNumber(ambient.rain, 0, 1, 0).toFixed(4)),
      cafe: Number(clampNumber(ambient.cafe, 0, 1, 0).toFixed(4)),
      vinyl: Number(clampNumber(ambient.vinyl, 0, 1, 0).toFixed(4)),
      fireplace: Number(clampNumber(ambient.fireplace, 0, 1, 0).toFixed(4)),
    },
    chimeType: chime,
    cycleSettings: {
      sessionsPerCycle: clampInt(cycle.sessionsPerCycle, 2, 6, 4),
      autoStartBreaks: Boolean(cycle.autoStartBreaks),
      autoStartFocus: Boolean(cycle.autoStartFocus),
    },
    showProgressCup: src.showProgressCup !== undefined ? Boolean(src.showProgressCup) : true,
    ambientLighting: Boolean(src.ambientLighting),
    wakeLockEnabled: src.wakeLockEnabled !== undefined ? Boolean(src.wakeLockEnabled) : true,
    updatedAt: clampInt(src.updatedAt, 0, 9999999999999, fallbackUpdatedAt),
  };
};

const sanitizeLoyalty = (input, fallbackUpdatedAt) => {
  const src = input && typeof input === 'object' ? input : {};
  const totalStamps = clampInt(src.totalStamps, 0, 1000000, 0);
  const computedCards = Math.floor(totalStamps / STAMPS_PER_CARD);
  const completedCards = Math.max(
    computedCards,
    clampInt(src.completedCards, 0, 100000, computedCards)
  );
  const claimedOrderKeys = Array.isArray(src.claimedOrderKeys)
    ? Array.from(
        new Set(
          src.claimedOrderKeys.filter(
            (key) => typeof key === 'string' && key.length > 0 && key.length <= 64
          )
        )
      ).slice(-100)
    : [];

  return {
    totalStamps,
    completedCards,
    selectedDrinkId: DRINK_IDS.includes(src.selectedDrinkId) ? src.selectedDrinkId : 'pour-over',
    claimedOrderKeys,
    updatedAt: clampInt(src.updatedAt, 0, 9999999999999, fallbackUpdatedAt),
  };
};

const sanitizeProfileDoc = (profile, uid, now) => {
  const src = profile && typeof profile === 'object' ? profile : {};
  const out = {
    uid: String(uid).slice(0, 128),
    displayName: sanitizeDisplayName(src.displayName),
    tagline: sanitizeTagline(src.tagline),
    timezone: sanitizeTimezone(src.timezone),
    createdAt: clampInt(src.createdAt, 0, 9999999999999, now),
    updatedAt: clampInt(src.updatedAt, 0, 9999999999999, now),
    preferences: sanitizePreferences(src.preferences, now),
    stats: {
      longestStreak: clampInt(src.stats && src.stats.longestStreak, 0, 10000, 0),
      totalFocusSeconds: clampInt(src.stats && src.stats.totalFocusSeconds, 0, 1000000000, 0),
      totalSessions: clampInt(src.stats && src.stats.totalSessions, 0, 1000000, 0),
      updatedAt: clampInt(src.stats && src.stats.updatedAt, 0, 9999999999999, now),
    },
  };

  if (typeof src.email === 'string' && (src.email === '' || EMAIL_RE.test(src.email.trim()))) {
    out.email = src.email.trim().slice(0, 320);
  }
  if (
    typeof src.photoURL === 'string' &&
    (src.photoURL === '' || src.photoURL.startsWith('https://') || src.photoURL.startsWith('http://'))
  ) {
    out.photoURL = src.photoURL.slice(0, 2048);
  }
  if (src.loyalty) {
    out.loyalty = sanitizeLoyalty(src.loyalty, now);
  }
  return out;
};

const applyProfilePatch = (current, patch, now) => {
  const next = { ...current };
  if (patch.displayName !== undefined) next.displayName = sanitizeDisplayName(patch.displayName, current.displayName);
  if (patch.tagline !== undefined) next.tagline = sanitizeTagline(patch.tagline);
  if (patch.timezone !== undefined) next.timezone = sanitizeTimezone(patch.timezone, current.timezone);
  next.updatedAt = now;
  return sanitizeProfileDoc(next, current.uid, now);
};

const applyPreferencesPatch = (currentProfile, patch, now) => {
  const merged = {
    ...(currentProfile.preferences || {}),
    ...(patch && typeof patch === 'object' ? patch : {}),
    ambientVolumes: {
      ...((currentProfile.preferences && currentProfile.preferences.ambientVolumes) || {}),
      ...((patch && patch.ambientVolumes) || {}),
    },
    cycleSettings: {
      ...((currentProfile.preferences && currentProfile.preferences.cycleSettings) || {}),
      ...((patch && patch.cycleSettings) || {}),
    },
    updatedAt: now,
  };
  return sanitizeProfileDoc(
    {
      ...currentProfile,
      preferences: sanitizePreferences(merged, now),
      updatedAt: now,
    },
    currentProfile.uid,
    now
  );
};

const applyLoyaltyPatch = (currentProfile, patch, now) => {
  const merged = {
    ...(currentProfile.loyalty || {}),
    ...(patch && typeof patch === 'object' ? patch : {}),
    updatedAt: now,
  };
  if (patch && patch.totalStamps !== undefined && patch.completedCards === undefined) {
    merged.completedCards = Math.floor(Number(merged.totalStamps) / 10) || 0;
  }
  return sanitizeProfileDoc(
    {
      ...currentProfile,
      loyalty: sanitizeLoyalty(merged, now),
      updatedAt: now,
    },
    currentProfile.uid,
    now
  );
};

const sanitizeTodoDoc = (todo, todoId, now) => {
  const src = todo && typeof todo === 'object' ? todo : {};
  const createdAt = clampInt(src.createdAt, 0, 9999999999999, now);
  const text = (typeof src.text === 'string' ? src.text : 'Untitled task').trim().slice(0, 500) || 'Untitled task';
  const out = {
    id: String(todoId).slice(0, 128),
    text,
    completed: Boolean(src.completed),
    createdAt,
    updatedAt: clampInt(src.updatedAt, 0, 9999999999999, now),
    order: typeof src.order === 'number' && Number.isFinite(src.order) ? src.order : createdAt,
  };
  if (typeof src.completedAt === 'number' && src.completedAt >= 0) out.completedAt = Math.round(src.completedAt);
  if (typeof src.sessionId === 'number' && src.sessionId >= 0) out.sessionId = Math.round(src.sessionId);
  if (typeof src.timeSpent === 'number' && src.timeSpent >= 0) out.timeSpent = clampInt(src.timeSpent, 0, 86400, 0);
  if (typeof src.projectId === 'string' && src.projectId.length <= 128) out.projectId = src.projectId;
  if (typeof src.timeEstimateMinutes === 'number' && src.timeEstimateMinutes >= 0) {
    out.timeEstimateMinutes = clampInt(src.timeEstimateMinutes, 0, 1440, 0);
  }
  if (typeof src.minutesAccumulated === 'number' && src.minutesAccumulated >= 0) {
    out.minutesAccumulated = clampInt(src.minutesAccumulated, 0, 100000, 0);
  }
  return out;
};

const applyTodoPatch = (current, patch, todoId, now) => {
  const next = { ...current, ...patch, id: todoId, createdAt: current.createdAt, updatedAt: now };
  if (patch.completed === false && patch.completedAt === undefined) {
    delete next.completedAt;
  }
  return sanitizeTodoDoc(next, todoId, now);
};

const sanitizeSessionDoc = (session, sessionId, now) => {
  const src = session && typeof session === 'object' ? session : {};
  const startedAt = clampInt(src.startedAt, 0, 9999999999999, now);
  const endedAt = Math.max(startedAt, clampInt(src.endedAt, 0, 9999999999999, startedAt));
  const out = {
    id: String(sessionId).slice(0, 128),
    startedAt,
    endedAt,
    durationSeconds: clampInt(src.durationSeconds, 1, 86400, 60),
    completed: Boolean(src.completed),
    kind: src.kind === 'break' ? 'break' : 'focus',
    updatedAt: clampInt(src.updatedAt, 0, 9999999999999, now),
  };
  if (src.drinkId && DRINK_IDS.includes(src.drinkId)) out.drinkId = src.drinkId;
  if (Array.isArray(src.taskIds)) {
    out.taskIds = src.taskIds.filter((id) => typeof id === 'string' && id.length > 0).slice(0, 100);
  }
  return out;
};

const applySessionPatch = (current, patch, sessionId, now) => {
  const next = { ...current, ...patch, id: sessionId, updatedAt: now };
  return sanitizeSessionDoc(next, sessionId, now);
};

const isEmailQuery = (value) => typeof value === 'string' && EMAIL_RE.test(value.trim());

module.exports = {
  SCENE_IDS,
  CHIME_TYPES,
  DRINK_IDS,
  sanitizePreferences,
  sanitizeLoyalty,
  sanitizeProfileDoc,
  applyProfilePatch,
  applyPreferencesPatch,
  applyLoyaltyPatch,
  sanitizeTodoDoc,
  applyTodoPatch,
  sanitizeSessionDoc,
  applySessionPatch,
  isEmailQuery,
  asBool,
};

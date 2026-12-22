import { getUnifiedFocusEntries, toLocalDateKey } from './focusStatsUtils';

export interface StreakData {
  current: number;
  longest: number;
  lastFocusDate: string | null;
}

const LONGEST_STREAK_KEY = 'pomodoro_longest_streak';

const toDateKey = toLocalDateKey;

const daysBetween = (a: string, b: string): number => {
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((db.getTime() - da.getTime()) / 86400000);
};

const getFocusDays = (): Set<string> => {
  const days = new Set<string>();
  getUnifiedFocusEntries().forEach((entry) => {
    days.add(toDateKey(entry.timestamp));
  });
  return days;
};

export const getStreakData = (): StreakData => {
  const days = getFocusDays();
  if (days.size === 0) {
    return { current: 0, longest: getStoredLongest(), lastFocusDate: null };
  }

  const sorted = Array.from(days).sort();
  const today = toDateKey(Date.now());
  const yesterday = toDateKey(Date.now() - 86400000);
  const lastFocusDate = sorted[sorted.length - 1];

  let current = 0;
  if (lastFocusDate === today || lastFocusDate === yesterday) {
    current = 1;
    for (let i = sorted.length - 2; i >= 0; i--) {
      if (daysBetween(sorted[i], sorted[i + 1]) === 1) {
        current++;
      } else {
        break;
      }
    }
  }

  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (daysBetween(sorted[i - 1], sorted[i]) === 1) {
      run++;
      longest = Math.max(longest, run);
    } else {
      run = 1;
    }
  }

  const stored = getStoredLongest();
  longest = Math.max(longest, stored);
  if (longest > stored) {
    try {
      localStorage.setItem(LONGEST_STREAK_KEY, String(longest));
    } catch {}
  }

  return { current, longest, lastFocusDate };
};

const getStoredLongest = (): number => {
  try {
    const v = localStorage.getItem(LONGEST_STREAK_KEY);
    if (v) {
      const n = parseInt(v, 10);
      if (!isNaN(n) && n >= 0) return n;
    }
  } catch {}
  return 0;
};

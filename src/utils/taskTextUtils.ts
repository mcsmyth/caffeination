export type TaskTextToken =
  | { type: 'text'; value: string }
  | { type: 'url'; value: string; label: string }
  | { type: 'tag'; value: string; tag: string };

const TASK_NOTES_KEY = 'pomodoro_task_notes_v1';
export const TASK_NOTES_UPDATED_EVENT = 'taskNotesUpdated';

/**
 * Parses standalone duration queries such as "45m", "50 min", "1h", "1h 30m", "1.5h"
 * into minutes clamped to [1, 120]. Returns null if the query is not a duration.
 */
export const parseDurationQuery = (raw: string): number | null => {
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  // e.g. "1h 30m", "1h30m", "2h"
  const hmMatch = s.match(/^(\d+(?:\.\d+)?)\s*h(?:r|rs|our|ours)?(?:\s*(\d+)\s*m(?:in|ins|inute|inutes)?)?$/);
  if (hmMatch) {
    const hours = parseFloat(hmMatch[1]);
    const mins = hmMatch[2] ? parseInt(hmMatch[2], 10) : 0;
    const total = Math.round(hours * 60 + mins);
    return total >= 1 && total <= 120 ? total : null;
  }

  // e.g. "45m", "45 min", "50mins"
  const mMatch = s.match(/^(\d+)\s*m(?:in|ins|inute|inutes)?$/);
  if (mMatch) {
    const total = parseInt(mMatch[1], 10);
    return total >= 1 && total <= 120 ? total : null;
  }

  return null;
};

/**
 * Parses quick task input like "Review PR #412 30m" or "Write RFC #backend 1h 30m"
 * into clean text + optional time estimate in minutes.
 */
export const parseTaskQuickInput = (
  raw: string
): { text: string; estimateMinutes?: number } => {
  const trimmed = raw.trim();
  if (!trimmed) return { text: '' };

  // Match trailing duration token (e.g., " 30m", " 1h 30m", " 2h", " 45min")
  const trailingHm = trimmed.match(/\s+(\d+)\s*h(?:\s*(\d+)\s*m(?:in)?)?$/i);
  if (trailingHm) {
    const mins = parseInt(trailingHm[1], 10) * 60 + (trailingHm[2] ? parseInt(trailingHm[2], 10) : 0);
    const cleaned = trimmed.slice(0, trailingHm.index).trim();
    if (cleaned.length > 0 && mins >= 1 && mins <= 480) {
      return { text: cleaned, estimateMinutes: mins };
    }
  }

  const trailingM = trimmed.match(/\s+(\d+)\s*m(?:in|ins)?$/i);
  if (trailingM) {
    const mins = parseInt(trailingM[1], 10);
    const cleaned = trimmed.slice(0, trailingM.index).trim();
    if (cleaned.length > 0 && mins >= 1 && mins <= 480) {
      return { text: cleaned, estimateMinutes: mins };
    }
  }

  return { text: trimmed };
};

/**
 * Extracts alphabetic-starting #tags (e.g. #pr, #bugs, #q2-launch) while ignoring
 * numeric issue/PR references such as "PR #412".
 */
export const extractTaskTags = (text: string): string[] => {
  const matches = text.match(/(?:^|\s)(#[a-zA-Z][a-zA-Z0-9_-]{0,23})\b/g);
  if (!matches) return [];
  const unique = new Set<string>();
  for (const m of matches) {
    unique.add(m.trim().toLowerCase());
  }
  return Array.from(unique);
};

/**
 * Formats a URL into a concise readable chip label (e.g. "github.com/.../412").
 */
export const formatCompactUrlLabel = (rawUrl: string): string => {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '');
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return host;
    const tail = parts[parts.length - 1];
    if (parts.length === 1) return `${host}/${tail}`.slice(0, 32);
    return `${host}/…/${tail}`.slice(0, 34);
  } catch {
    return rawUrl.slice(0, 30);
  }
};

/**
 * Tokenizes task text into plain text, clickable https/http URL chips, and #tag pills.
 */
export const tokenizeTaskText = (text: string): TaskTextToken[] => {
  if (!text) return [];
  const pattern = /(https?:\/\/[^\s<>()]+)|((?:^|\s)#[a-zA-Z][a-zA-Z0-9_-]{0,23}\b)/g;
  const tokens: TaskTextToken[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const fullMatch = match[0];
    const matchStart = match.index;

    if (match[1]) {
      // URL match
      if (matchStart > lastIndex) {
        tokens.push({ type: 'text', value: text.slice(lastIndex, matchStart) });
      }
      // Trim trailing punctuation like "." or ","
      let url = match[1];
      let trailing = '';
      while (/[.,;:!?)]$/.test(url)) {
        trailing = url.slice(-1) + trailing;
        url = url.slice(0, -1);
      }
      tokens.push({
        type: 'url',
        value: url,
        label: formatCompactUrlLabel(url),
      });
      if (trailing) {
        tokens.push({ type: 'text', value: trailing });
      }
      lastIndex = matchStart + fullMatch.length;
    } else if (match[2]) {
      // Tag match (may include a leading space)
      const leadingSpace = fullMatch.startsWith(' ') ? ' ' : '';
      const tagStart = matchStart + leadingSpace.length;
      if (tagStart > lastIndex) {
        tokens.push({ type: 'text', value: text.slice(lastIndex, tagStart) });
      }
      const rawTag = fullMatch.trim();
      tokens.push({
        type: 'tag',
        value: rawTag,
        tag: rawTag.toLowerCase(),
      });
      lastIndex = matchStart + fullMatch.length;
    }
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
};

/**
 * Formats an estimated wall-clock completion time (e.g. "2:15 PM") from a remaining duration.
 */
export const formatEndsAtTime = (
  remainingSeconds: number,
  nowMs: number = Date.now()
): string => {
  if (remainingSeconds <= 0) return '';
  const endDate = new Date(nowMs + remainingSeconds * 1000);
  return endDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

// ==================== Per-Task "Where I Left Off" Context Notes ====================

const loadNotesMap = (): Record<string, string> => {
  try {
    const raw = localStorage.getItem(TASK_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const getTaskNote = (taskId: string | null | undefined): string => {
  if (!taskId) return '';
  return loadNotesMap()[taskId] ?? '';
};

export const setTaskNote = (taskId: string, note: string): void => {
  if (!taskId) return;
  const map = loadNotesMap();
  const trimmed = note.trim().slice(0, 160);
  if (trimmed) {
    map[taskId] = trimmed;
  } else {
    delete map[taskId];
  }
  try {
    localStorage.setItem(TASK_NOTES_KEY, JSON.stringify(map));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TASK_NOTES_UPDATED_EVENT, { detail: { taskId, note: trimmed } }));
  }
};

export const clearTaskNote = (taskId: string): void => {
  setTaskNote(taskId, '');
};

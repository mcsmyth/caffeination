import { FocusSession } from '../db/db';
import { getCachedSessions } from '../db/store';
import { toLocalDateKey } from './focusStatsUtils';
import { formatMinutes, loadTodos, TodoItem } from './todoUtils';

/**
 * Generates a concise Slack/Linear-ready Markdown standup summary from completed
 * focus sessions and tasks. Defaults to today; falls back to the latest active day
 * if today has no logged work yet.
 */
export const generateStandupMarkdown = (
  sessions: FocusSession[] = getCachedSessions(),
  todos: TodoItem[] = loadTodos(),
  nowMs: number = Date.now()
): string => {
  const todayKey = toLocalDateKey(nowMs);
  const completedFocus = sessions.filter((s) => s.completed && s.kind !== 'break');

  const todaySessions = completedFocus.filter(
    (s) => toLocalDateKey(s.endedAt || s.startedAt) === todayKey
  );
  const todayCompletedTodos = todos.filter(
    (t) => t.completed && t.completedAt && toLocalDateKey(t.completedAt) === todayKey
  );

  // Pick today if there's activity, otherwise most recent day with completed sessions
  let targetKey = todayKey;
  let headingLabel = 'Today';
  if (todaySessions.length === 0 && todayCompletedTodos.length === 0 && completedFocus.length > 0) {
    const latest = [...completedFocus].sort(
      (a, b) => (b.endedAt || b.startedAt) - (a.endedAt || a.startedAt)
    )[0];
    targetKey = toLocalDateKey(latest.endedAt || latest.startedAt);
    headingLabel = targetKey;
  }

  const daySessions = completedFocus.filter(
    (s) => toLocalDateKey(s.endedAt || s.startedAt) === targetKey
  );
  const totalMinutes = Math.round(
    daySessions.reduce((sum, s) => sum + s.durationSeconds, 0) / 60
  );
  const dayCompletedTodos = todos.filter(
    (t) => t.completed && t.completedAt && toLocalDateKey(t.completedAt) === targetKey
  );
  const activeTodos = todos
    .filter((t) => !t.completed)
    .sort((a, b) => b.order - a.order)
    .slice(0, 5);

  const lines: string[] = [];
  lines.push(`**Daily Focus Standup (${headingLabel})**`);
  if (daySessions.length > 0) {
    lines.push(
      `- Focused: ${formatMinutes(totalMinutes)} across ${daySessions.length} session${daySessions.length === 1 ? '' : 's'}`
    );
  }

  lines.push('');
  lines.push('**Completed**');
  if (dayCompletedTodos.length > 0) {
    for (const todo of dayCompletedTodos) {
      const mins =
        todo.minutesAccumulated && todo.minutesAccumulated > 0
          ? ` (${formatMinutes(todo.minutesAccumulated)})`
          : '';
      lines.push(`- [x] ${todo.text}${mins}`);
    }
  } else {
    lines.push('- (No completed tasks logged yet)');
  }

  lines.push('');
  lines.push('**Up Next**');
  if (activeTodos.length > 0) {
    for (const todo of activeTodos) {
      const est = todo.timeEstimateMinutes ? ` (est. ${formatMinutes(todo.timeEstimateMinutes)})` : '';
      lines.push(`- [ ] ${todo.text}${est}`);
    }
  } else {
    lines.push('- (No active tasks queued)');
  }

  return lines.join('\n');
};

export const copyStandupToClipboard = async (
  sessions: FocusSession[] = getCachedSessions(),
  todos: TodoItem[] = loadTodos(),
  nowMs: number = Date.now()
): Promise<{ markdown: string; copied: boolean }> => {
  const markdown = generateStandupMarkdown(sessions, todos, nowMs);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(markdown);
      return { markdown, copied: true };
    }
  } catch {}

  // Fallback for older browsers / non-secure contexts
  try {
    const textarea = document.createElement('textarea');
    textarea.value = markdown;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return { markdown, copied: ok };
  } catch {
    return { markdown, copied: false };
  }
};

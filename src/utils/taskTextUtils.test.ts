import { FocusSession } from '../db/db';
import { TodoItem } from './todoUtils';
import {
  clearTaskNote,
  extractTaskTags,
  getTaskNote,
  parseDurationQuery,
  parseTaskQuickInput,
  setTaskNote,
  tokenizeTaskText,
} from './taskTextUtils';
import { generateStandupMarkdown } from './standupUtils';

describe('taskTextUtils', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('parseDurationQuery parses minutes and hours within 1..120m', () => {
    expect(parseDurationQuery('45m')).toBe(45);
    expect(parseDurationQuery('50 min')).toBe(50);
    expect(parseDurationQuery('1h')).toBe(60);
    expect(parseDurationQuery('1h 30m')).toBe(90);
    expect(parseDurationQuery('1.5h')).toBe(90);
    expect(parseDurationQuery('2h')).toBe(120);
    expect(parseDurationQuery('3h')).toBeNull();
    expect(parseDurationQuery('review pr')).toBeNull();
  });

  test('parseTaskQuickInput extracts trailing estimates without corrupting task text', () => {
    expect(parseTaskQuickInput('Review PR #412 30m')).toEqual({
      text: 'Review PR #412',
      estimateMinutes: 30,
    });
    expect(parseTaskQuickInput('Write RFC #backend 1h 30m')).toEqual({
      text: 'Write RFC #backend',
      estimateMinutes: 90,
    });
    expect(parseTaskQuickInput('Fix flaky CI test')).toEqual({
      text: 'Fix flaky CI test',
    });
  });

  test('extractTaskTags extracts alphabetic #tags while ignoring PR/issue numbers like #412', () => {
    expect(extractTaskTags('Review PR #412 #PR #backend-api')).toEqual(['#pr', '#backend-api']);
    expect(extractTaskTags('Fix #123 and #99')).toEqual([]);
  });

  test('tokenizeTaskText splits plain text, clickable URL chips, and #tag pills cleanly', () => {
    const tokens = tokenizeTaskText(
      'Review https://github.com/acme/web/pull/412 #pr before standup.'
    );
    expect(tokens).toEqual([
      { type: 'text', value: 'Review ' },
      {
        type: 'url',
        value: 'https://github.com/acme/web/pull/412',
        label: 'github.com/…/412',
      },
      { type: 'text', value: ' ' },
      { type: 'tag', value: '#pr', tag: '#pr' },
      { type: 'text', value: ' before standup.' },
    ]);
  });

  test('per-task context notes persist and clear cleanly', () => {
    setTaskNote('task-1', 'Check retry backoff in webhook handler');
    expect(getTaskNote('task-1')).toBe('Check retry backoff in webhook handler');
    clearTaskNote('task-1');
    expect(getTaskNote('task-1')).toBe('');
  });
});

describe('standupUtils', () => {
  test('generateStandupMarkdown formats today focus time, completed tasks, and up-next queue', () => {
    const now = new Date();
    now.setHours(15, 0, 0, 0);
    const nowMs = now.getTime();

    const sessions: FocusSession[] = [
      {
        id: 's1',
        startedAt: nowMs - 45 * 60 * 1000,
        endedAt: nowMs,
        durationSeconds: 45 * 60,
        completed: true,
        kind: 'focus',
      },
      {
        id: 's2',
        startedAt: nowMs - 10 * 60 * 1000,
        endedAt: nowMs,
        durationSeconds: 5 * 60,
        completed: true,
        kind: 'break',
      },
    ];

    const todos: TodoItem[] = [
      {
        id: 't1',
        text: 'Ship auth token refresh #backend',
        completed: true,
        createdAt: nowMs - 3600_000,
        completedAt: nowMs - 60_000,
        order: 1,
        minutesAccumulated: 45,
      },
      {
        id: 't2',
        text: 'Review PR #412 #pr',
        completed: false,
        createdAt: nowMs,
        order: 2,
        timeEstimateMinutes: 30,
      },
    ];

    const md = generateStandupMarkdown(sessions, todos, nowMs);
    expect(md).toContain('**Daily Focus Standup (Today)**');
    expect(md).toContain('Focused: 45m across 1 session');
    expect(md).toContain('- [x] Ship auth token refresh #backend (45m)');
    expect(md).toContain('- [ ] Review PR #412 #pr (est. 30m)');
  });
});

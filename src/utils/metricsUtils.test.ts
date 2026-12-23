import {
  enterPageView,
  flushActivePageTime,
  getAggregatedLaunchMetrics,
  getUsageMetricsDays,
  handlePageVisibilityChange,
  isMetricsEnabled,
  mergeUsageMetricsDaily,
  recordSiteVisit,
  resetPageTrackerForTest,
  sanitizeUsageMetricsDaily,
  setMetricsEnabled,
  trackFeatureUsage,
} from './metricsUtils';

describe('metricsUtils', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetPageTrackerForTest();
  });

  test('recordSiteVisit deduplicates visits within 30 minutes and counts new visits after 30 minutes', () => {
    const t0 = new Date(2026, 11, 22, 10, 0, 0).getTime();

    expect(recordSiteVisit(t0)).toBe(true);
    expect(recordSiteVisit(t0 + 5 * 60 * 1000)).toBe(false);

    let summary = getAggregatedLaunchMetrics(7, t0 + 5 * 60 * 1000);
    expect(summary.totalVisits).toBe(1);
    expect(summary.todayVisits).toBe(1);

    // After 31 minutes of inactivity (36m after t0, 31m after lastSeen at t0+5m), starts a new visit
    const t1 = t0 + 36 * 60 * 1000;
    expect(recordSiteVisit(t1)).toBe(true);

    summary = getAggregatedLaunchMetrics(7, t1);
    expect(summary.totalVisits).toBe(2);
    expect(summary.todayVisits).toBe(2);
  });

  test('tracks foreground time on pages and pauses while tab is hidden', () => {
    const t0 = new Date(2026, 11, 22, 12, 0, 0).getTime();

    enterPageView('timer_idle', t0);
    // 45 seconds on timer_idle
    enterPageView('timer_focus', t0 + 45_000);
    // 120 seconds on timer_focus, then hide tab
    handlePageVisibilityChange(false, t0 + 165_000);
    // 600 seconds pass while tab is hidden (should NOT be counted)
    handlePageVisibilityChange(true, t0 + 765_000);
    // 30 more seconds visible on timer_focus, then flush
    flushActivePageTime(t0 + 795_000, false);

    const summary = getAggregatedLaunchMetrics(7, t0 + 795_000);
    expect(summary.totalActiveSeconds).toBe(195);

    const focusEntry = summary.pageBreakdown.find((p) => p.page === 'timer_focus');
    const idleEntry = summary.pageBreakdown.find((p) => p.page === 'timer_idle');
    expect(focusEntry?.seconds).toBe(150);
    expect(idleEntry?.seconds).toBe(45);
    expect(summary.pageBreakdown[0].page).toBe('timer_focus');
  });

  test('tracks feature usage counts and respects privacy opt-out toggle', () => {
    const t0 = new Date(2026, 11, 22, 14, 0, 0).getTime();

    expect(isMetricsEnabled()).toBe(true);
    trackFeatureUsage('timer_start', 1, t0);
    trackFeatureUsage('timer_start', 1, t0 + 1000);
    trackFeatureUsage('command_palette', 1, t0 + 2000);

    // Disable metrics — subsequent calls should be ignored
    setMetricsEnabled(false);
    expect(isMetricsEnabled()).toBe(false);
    expect(recordSiteVisit(t0 + 3000)).toBe(false);
    trackFeatureUsage('pip_open', 1, t0 + 4000);

    const summary = getAggregatedLaunchMetrics(7, t0 + 4000);
    expect(summary.totalVisits).toBe(0);
    expect(summary.featureBreakdown).toEqual([
      expect.objectContaining({ feature: 'timer_start', count: 2 }),
      expect.objectContaining({ feature: 'command_palette', count: 1 }),
    ]);

    setMetricsEnabled(true);
    expect(isMetricsEnabled()).toBe(true);
  });

  test('sanitizeUsageMetricsDaily strips unknown keys and clamps bounds', () => {
    const clean = sanitizeUsageMetricsDaily(
      {
        dateKey: '2026-12-22',
        visits: 999999,
        totalActiveSeconds: 120000,
        pageSeconds: {
          timer_focus: 90000,
          ...({ unknown_page: 500 } as Record<string, number>),
        },
        featureCounts: {
          timer_start: 200000,
          ...({ sneaky_key: 10 } as Record<string, number>),
        },
        updatedAt: 1700000000000,
      },
      '2026-12-22'
    );

    expect(clean.visits).toBe(10000);
    expect(clean.totalActiveSeconds).toBe(86400);
    expect(clean.pageSeconds).toEqual({ timer_focus: 86400 });
    expect(clean.featureCounts).toEqual({ timer_start: 100000 });
  });

  test('mergeUsageMetricsDaily takes monotonic max across local and remote rollups', () => {
    const local = sanitizeUsageMetricsDaily(
      {
        dateKey: '2026-12-22',
        visits: 2,
        totalActiveSeconds: 400,
        pageSeconds: { timer_focus: 300, analytics: 100 },
        featureCounts: { timer_start: 3, pip_open: 1 },
        updatedAt: 1000,
      },
      '2026-12-22'
    );
    const remote = sanitizeUsageMetricsDaily(
      {
        dateKey: '2026-12-22',
        visits: 4,
        totalActiveSeconds: 520,
        pageSeconds: { timer_focus: 250, settings: 200 },
        featureCounts: { timer_start: 5, standup_copy: 2 },
        updatedAt: 2000,
      },
      '2026-12-22'
    );

    const merged = mergeUsageMetricsDaily(local, remote);
    expect(merged.visits).toBe(4);
    expect(merged.pageSeconds).toEqual({
      timer_focus: 300,
      analytics: 100,
      settings: 200,
    });
    expect(merged.totalActiveSeconds).toBe(600);
    expect(merged.featureCounts).toEqual({
      timer_start: 5,
      pip_open: 1,
      standup_copy: 2,
    });
    expect(merged.updatedAt).toBe(2000);
  });

  test('getUsageMetricsDays returns exact trailing window length', () => {
    const now = new Date(2026, 11, 22, 15, 0, 0).getTime();
    const days = getUsageMetricsDays(14, now);
    expect(days).toHaveLength(14);
    expect(days[13].dateKey).toBe('2026-12-22');
  });
});

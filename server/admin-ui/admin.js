(function () {
  const state = {
    token: null,
    user: null,
    users: [],
    nextPageToken: null,
    metrics: null,
    metricsDays: '14',
    trendMetric: 'activeUsers',
  };

  const FEATURE_LABELS = {
    timer_start: 'Timer Started',
    timer_complete: 'Session Completed',
    timer_reset: 'Timer Reset',
    preset_change: 'Preset Switched',
    custom_time_set: 'Custom Timer Set',
    drink_pick: 'Brew Drink Changed',
    loyalty_view: 'Loyalty Card Opened',
    task_add: 'Task Added',
    task_complete: 'Task Completed',
    quick_capture: 'Quick Distraction Parked (Q)',
    command_palette: 'Spotlight Search (⌘K)',
    pip_open: 'Floating Mini-Timer (PiP)',
    standup_copy: 'Daily Standup Copied',
    ambience_use: 'Café Ambience Adjusted',
    music_toggle: 'Lofi Music Toggled',
    scene_change: 'Café Scene Changed',
    sign_in_prompt: 'Sign-In Modal Opened',
    sign_in_complete: 'Sign-In Completed',
    analytics_view: 'Analytics Viewed',
    feedback_submit: 'Feedback Submitted',
    waitlist_signup: 'iOS Waitlist Joined',
  };

  const PAGE_LABELS = {
    timer_idle: 'Timer (Idle)',
    timer_focus: 'Focus Mode',
    analytics: 'Analytics',
    settings: 'Settings',
    tasks: 'Tasks Drawer',
    brew_menu: 'Brew Menu',
    loyalty_card: 'Loyalty Card',
    command_palette: 'Spotlight (⌘K)',
    profile: 'User Profile',
    sign_in: 'Sign In Modal',
  };

  const els = {
    setupPanel: document.getElementById('setup-panel'),
    setupCopy: document.getElementById('setup-copy'),
    signinPanel: document.getElementById('signin-panel'),
    signinError: document.getElementById('signin-error'),
    workspace: document.getElementById('workspace'),
    sessionBar: document.getElementById('session-bar'),
    adminIdentity: document.getElementById('admin-identity'),
    metricsMeta: document.getElementById('metrics-meta'),
    metricsError: document.getElementById('metrics-error'),
    metricsKpis: document.getElementById('metrics-kpis'),
    metricsWindow: document.getElementById('metrics-window'),
    refreshMetrics: document.getElementById('refresh-metrics'),
    trendMetric: document.getElementById('trend-metric'),
    trendChart: document.getElementById('trend-chart'),
    featuresBreakdown: document.getElementById('features-breakdown'),
    pagesBreakdown: document.getElementById('pages-breakdown'),
    usersMeta: document.getElementById('users-meta'),
    usersError: document.getElementById('users-error'),
    usersTbody: document.getElementById('users-tbody'),
    refreshUsers: document.getElementById('refresh-users'),
    loadMoreUsers: document.getElementById('load-more-users'),
    lookupForm: document.getElementById('lookup-form'),
    lookupQuery: document.getElementById('lookup-query'),
    lookupError: document.getElementById('lookup-error'),
    userPanel: document.getElementById('user-panel'),
    accountDetails: document.getElementById('account-details'),
    profileForm: document.getElementById('profile-form'),
    preferencesForm: document.getElementById('preferences-form'),
    loyaltyForm: document.getElementById('loyalty-form'),
    todosList: document.getElementById('todos-list'),
    sessionsList: document.getElementById('sessions-list'),
    statusNote: document.getElementById('status-note'),
  };

  const show = (el, on) => el.classList.toggle('hidden', !on);
  const setError = (el, message) => {
    el.hidden = !message;
    el.textContent = message || '';
  };
  const setStatus = (message) => {
    els.statusNote.hidden = !message;
    els.statusNote.textContent = message || '';
  };

  const formatDate = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  };

  const formatDuration = (seconds) => {
    const secs = Math.max(0, Math.round(Number(seconds) || 0));
    if (secs < 60) return secs + 's';
    const mins = Math.round(secs / 60);
    if (mins < 60) return mins + 'm';
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? hrs + 'h ' + rem + 'm' : hrs + 'h';
  };

  const formatProvider = (id) => {
    if (id === 'google.com') return 'Google';
    if (id === 'github.com') return 'GitHub';
    return id;
  };

  const api = async (path, options) => {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, (options && options.headers) || {});
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    const resp = await fetch(path, Object.assign({}, options, { headers }));
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(data.message || data.error || 'Request failed');
      err.status = resp.status;
      err.code = data.error;
      throw err;
    }
    return data;
  };

  const fillAccount = (record) => {
    const auth = record.auth || {};
    const profile = record.profile || {};
    const providers = Array.isArray(auth.providers) && auth.providers.length
      ? auth.providers.map(formatProvider).join(', ')
      : '—';
    const rows = [
      ['UID', auth.uid || ''],
      ['Email', auth.email || profile.email || ''],
      ['Providers', providers],
      ['Auth created', formatDate(auth.createdAt)],
      ['Last sign-in', formatDate(auth.lastSignInAt)],
      ['Disabled', auth.disabled ? 'yes' : 'no'],
      ['Profile updated', profile.updatedAt ? formatDate(profile.updatedAt) : 'No cloud profile'],
    ];
    els.accountDetails.textContent = '';
    rows.forEach(([label, value]) => {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = String(value);
      els.accountDetails.appendChild(dt);
      els.accountDetails.appendChild(dd);
    });
  };

  const fillProfile = (profile) => {
    els.profileForm.displayName.value = (profile && profile.displayName) || '';
    els.profileForm.tagline.value = (profile && profile.tagline) || '';
    els.profileForm.timezone.value = (profile && profile.timezone) || '';
    els.profileForm.querySelector('button').disabled = !profile;
  };

  const fillPreferences = (profile) => {
    const prefs = (profile && profile.preferences) || {};
    const form = els.preferencesForm;
    form.customTimeSeconds.value = prefs.customTimeSeconds ?? 1500;
    form.dailyGoalMinutes.value = prefs.dailyGoalMinutes ?? 120;
    form.coffeeShopImageId.value = prefs.coffeeShopImageId || 'coffee-shop-1';
    form.selectedSongIndex.value = prefs.selectedSongIndex ?? 0;
    form.musicVolume.value = prefs.musicVolume ?? 0.3;
    form.chimeType.value = prefs.chimeType || 'bell';
    form.sessionsPerCycle.value = (prefs.cycleSettings && prefs.cycleSettings.sessionsPerCycle) || 4;
    form.darkMode.checked = Boolean(prefs.darkMode);
    form.musicMuted.checked = Boolean(prefs.musicMuted);
    form.autoStartBreaks.checked = Boolean(prefs.cycleSettings && prefs.cycleSettings.autoStartBreaks);
    form.autoStartFocus.checked = Boolean(prefs.cycleSettings && prefs.cycleSettings.autoStartFocus);
    form.showProgressCup.checked = prefs.showProgressCup !== false;
    form.ambientLighting.checked = Boolean(prefs.ambientLighting);
    form.wakeLockEnabled.checked = prefs.wakeLockEnabled !== false;
    const ambient = prefs.ambientVolumes || {};
    form.rain.value = ambient.rain ?? 0;
    form.cafe.value = ambient.cafe ?? 0;
    form.vinyl.value = ambient.vinyl ?? 0;
    form.fireplace.value = ambient.fireplace ?? 0;
    form.querySelector('button').disabled = !profile;
  };

  const fillLoyalty = (profile) => {
    const loyalty = (profile && profile.loyalty) || {};
    els.loyaltyForm.totalStamps.value = loyalty.totalStamps ?? 0;
    els.loyaltyForm.completedCards.value = loyalty.completedCards ?? 0;
    els.loyaltyForm.selectedDrinkId.value = loyalty.selectedDrinkId || 'pour-over';
    els.loyaltyForm.querySelector('button').disabled = !profile;
  };

  const renderTodos = (todos) => {
    els.todosList.innerHTML = '';
    (todos || []).forEach((todo) => {
      const item = document.createElement('form');
      item.className = 'item stack';
      item.innerHTML =
        '<label>Text <input name="text" maxlength="500" /></label>' +
        '<label class="check"><input name="completed" type="checkbox" /> Completed</label>' +
        '<label>Time spent (seconds) <input name="timeSpent" type="number" min="0" max="86400" /></label>' +
        '<label>Estimate (minutes) <input name="timeEstimateMinutes" type="number" min="0" max="1440" /></label>' +
        '<button type="submit">Save todo</button>';
      item.text.value = todo.text || '';
      item.completed.checked = Boolean(todo.completed);
      item.timeSpent.value = todo.timeSpent ?? 0;
      item.timeEstimateMinutes.value = todo.timeEstimateMinutes ?? 0;
      item.addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
          await api('/api/admin/users/' + encodeURIComponent(state.user.auth.uid) + '/todos/' + encodeURIComponent(todo.id), {
            method: 'PATCH',
            body: JSON.stringify({
              text: item.text.value,
              completed: item.completed.checked,
              timeSpent: Number(item.timeSpent.value),
              timeEstimateMinutes: Number(item.timeEstimateMinutes.value),
            }),
          });
          setStatus('Todo saved and updatedAt bumped.');
          await lookup(state.user.auth.uid);
        } catch (err) {
          setStatus(err.message);
        }
      });
      els.todosList.appendChild(item);
    });
    if (!todos || todos.length === 0) {
      els.todosList.textContent = 'No cloud todos.';
    }
  };

  const renderSessions = (sessions) => {
    els.sessionsList.innerHTML = '';
    (sessions || []).forEach((session) => {
      const item = document.createElement('form');
      item.className = 'item stack';
      item.innerHTML =
        '<label>Duration (seconds) <input name="durationSeconds" type="number" min="1" max="86400" /></label>' +
        '<label class="check"><input name="completed" type="checkbox" /> Completed</label>' +
        '<label>Kind <select name="kind"><option value="focus">focus</option><option value="break">break</option></select></label>' +
        '<button type="submit">Save session</button>';
      item.durationSeconds.value = session.durationSeconds ?? 60;
      item.completed.checked = Boolean(session.completed);
      item.kind.value = session.kind === 'break' ? 'break' : 'focus';
      item.addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
          await api(
            '/api/admin/users/' + encodeURIComponent(state.user.auth.uid) + '/sessions/' + encodeURIComponent(session.id),
            {
              method: 'PATCH',
              body: JSON.stringify({
                durationSeconds: Number(item.durationSeconds.value),
                completed: item.completed.checked,
                kind: item.kind.value,
              }),
            }
          );
          setStatus('Session saved and updatedAt bumped.');
          await lookup(state.user.auth.uid);
        } catch (err) {
          setStatus(err.message);
        }
      });
      els.sessionsList.appendChild(item);
    });
    if (!sessions || sessions.length === 0) {
      els.sessionsList.textContent = 'No cloud sessions.';
    }
  };

  const renderUsersList = () => {
    els.usersTbody.textContent = '';
    const selectedUid = state.user && state.user.auth ? state.user.auth.uid : null;
    if (!state.users.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'muted';
      td.textContent = 'No signed-up users found.';
      tr.appendChild(td);
      els.usersTbody.appendChild(tr);
      els.usersMeta.textContent = '0 signed-up users';
      show(els.loadMoreUsers, false);
      return;
    }

    els.usersMeta.textContent =
      'Showing ' + state.users.length + (state.nextPageToken ? '+ signed-up users' : ' signed-up users');
    show(els.loadMoreUsers, Boolean(state.nextPageToken));

    state.users.forEach((u) => {
      const tr = document.createElement('tr');
      if (selectedUid && u.uid === selectedUid) tr.className = 'selected';

      const tdUser = document.createElement('td');
      const primary = document.createElement('div');
      primary.className = 'user-primary';
      primary.textContent = u.profileDisplayName || u.displayName || u.email || u.uid;
      const sub = document.createElement('div');
      sub.className = 'user-sub';
      sub.textContent = (u.email ? u.email + ' · ' : '') + u.uid;
      tdUser.appendChild(primary);
      tdUser.appendChild(sub);

      const tdProviders = document.createElement('td');
      const providers = Array.isArray(u.providers) && u.providers.length ? u.providers : [];
      if (!providers.length) {
        tdProviders.textContent = '—';
      } else {
        providers.forEach((p) => {
          const span = document.createElement('span');
          span.className = 'badge';
          span.textContent = formatProvider(p);
          tdProviders.appendChild(span);
        });
      }

      const tdCreated = document.createElement('td');
      tdCreated.textContent = formatDate(u.createdAt);

      const tdLast = document.createElement('td');
      tdLast.textContent = formatDate(u.lastSignInAt);

      const tdActivity = document.createElement('td');
      tdActivity.textContent = u.hasProfile
        ? u.totalSessions + ' sessions · ' + u.totalStamps + ' stamps'
        : 'No cloud profile';

      const tdAction = document.createElement('td');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = 'Inspect';
      btn.addEventListener('click', async () => {
        try {
          els.lookupQuery.value = u.email || u.uid;
          await lookup(u.uid);
          setStatus('User loaded.');
          els.userPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (err) {
          setError(els.lookupError, err.message);
        }
      });
      tdAction.appendChild(btn);

      tr.appendChild(tdUser);
      tr.appendChild(tdProviders);
      tr.appendChild(tdCreated);
      tr.appendChild(tdLast);
      tr.appendChild(tdActivity);
      tr.appendChild(tdAction);
      els.usersTbody.appendChild(tr);
    });
  };

  const loadUsers = async ({ append = false } = {}) => {
    setError(els.usersError, '');
    els.refreshUsers.disabled = true;
    els.loadMoreUsers.disabled = true;
    if (!append) {
      els.usersMeta.textContent = 'Loading users…';
    }
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (append && state.nextPageToken) {
        params.set('pageToken', state.nextPageToken);
      }
      const data = await api('/api/admin/users?' + params.toString());
      const incoming = Array.isArray(data.users) ? data.users : [];
      state.users = append ? state.users.concat(incoming) : incoming;
      state.nextPageToken = data.nextPageToken || null;
      renderUsersList();
    } catch (err) {
      setError(els.usersError, err.message || 'Could not load signed-up users.');
      els.usersMeta.textContent = 'Could not load users';
    } finally {
      els.refreshUsers.disabled = false;
      els.loadMoreUsers.disabled = false;
    }
  };

  const renderTrendChart = () => {
    els.trendChart.textContent = '';
    const trend = (state.metrics && state.metrics.dailyTrend) || [];
    if (!trend.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No daily activity recorded yet.';
      els.trendChart.appendChild(p);
      return;
    }

    const metricKey = state.trendMetric;
    const values = trend.map((d) =>
      metricKey === 'focusMinutes' ? Math.round((d.focusSeconds || 0) / 60) : Number(d[metricKey] || 0)
    );
    const maxVal = Math.max(1, ...values);
    const showEvery = trend.length > 20 ? 5 : trend.length > 10 ? 2 : 1;

    trend.forEach((d, idx) => {
      const val = values[idx];
      const col = document.createElement('div');
      col.className = 'trend-col';
      col.title =
        d.dateKey +
        '\nActive users: ' +
        d.activeUsers +
        '\nVisits: ' +
        d.visits +
        '\nFocus: ' +
        formatDuration(d.focusSeconds) +
        ' (' +
        d.sessions +
        ' sessions)' +
        '\nTasks completed: ' +
        d.tasksCompleted;

      const bar = document.createElement('div');
      bar.className = 'trend-bar' + (val === 0 ? ' zero' : '');
      bar.style.height = val === 0 ? '3px' : Math.max(6, Math.round((val / maxVal) * 86)) + 'px';

      const label = document.createElement('span');
      label.className = 'trend-label';
      const isEdge = idx === 0 || idx === trend.length - 1;
      label.textContent = isEdge || idx % showEvery === 0 ? d.dateKey.slice(5) : '';

      col.appendChild(bar);
      col.appendChild(label);
      els.trendChart.appendChild(col);
    });
  };

  const renderBarsList = (container, rows, emptyText) => {
    container.textContent = '';
    if (!rows || !rows.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = emptyText;
      container.appendChild(p);
      return;
    }
    const maxVal = Math.max(1, ...rows.map((r) => r.value));
    rows.forEach((r) => {
      const row = document.createElement('div');
      row.className = 'bar-row';

      const meta = document.createElement('div');
      meta.className = 'bar-meta';
      const name = document.createElement('span');
      name.textContent = r.label;
      const val = document.createElement('span');
      val.className = 'bar-val';
      val.textContent = r.display;
      meta.appendChild(name);
      meta.appendChild(val);

      const track = document.createElement('div');
      track.className = 'bar-track';
      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      fill.style.width = Math.max(3, Math.round((r.value / maxVal) * 100)) + '%';
      track.appendChild(fill);

      row.appendChild(meta);
      row.appendChild(track);
      container.appendChild(row);
    });
  };

  const renderMetrics = () => {
    const data = state.metrics;
    if (!data || !data.summary) return;
    const s = data.summary;
    const windowLabel = data.windowDays === 'all' ? 'All time' : 'Last ' + data.windowDays + ' days';
    els.metricsMeta.textContent = windowLabel + ' · Updated ' + formatDate(data.generatedAt);

    const kpis = [
      {
        label: 'Signed-up users',
        value: String(s.totalUsers),
        sub: '+' + s.newUsersInWindow + ' in window',
      },
      {
        label: 'Active users',
        value: s.dau + ' / ' + s.wau + ' / ' + s.mau,
        sub: 'DAU / WAU / MAU',
      },
      {
        label: 'Visits',
        value: String(s.totalVisits),
        sub: s.activeUsersInWindow + ' active in window',
      },
      {
        label: 'Active app time',
        value: formatDuration(s.totalActiveSeconds),
        sub: s.totalVisits > 0 ? formatDuration(s.totalActiveSeconds / s.totalVisits) + ' avg/visit' : 'No visits yet',
      },
      {
        label: 'Focus logged',
        value: formatDuration(s.totalFocusSeconds),
        sub: s.totalSessions + ' sessions',
      },
      {
        label: 'Tasks & stamps',
        value: String(s.totalTasksCompleted),
        sub: s.totalStamps + ' loyalty stamps total',
      },
    ];

    els.metricsKpis.textContent = '';
    kpis.forEach((k) => {
      const card = document.createElement('div');
      card.className = 'kpi';
      const lbl = document.createElement('div');
      lbl.className = 'kpi-label';
      lbl.textContent = k.label;
      const val = document.createElement('div');
      val.className = 'kpi-value';
      val.textContent = k.value;
      const sub = document.createElement('div');
      sub.className = 'kpi-sub';
      sub.textContent = k.sub;
      card.appendChild(lbl);
      card.appendChild(val);
      card.appendChild(sub);
      els.metricsKpis.appendChild(card);
    });

    renderTrendChart();

    renderBarsList(
      els.featuresBreakdown,
      (data.featureBreakdown || []).map((f) => ({
        label: FEATURE_LABELS[f.feature] || f.feature,
        value: f.count,
        display: f.count + ' (' + f.pct + '%)',
      })),
      'No feature events recorded in this window.'
    );

    renderBarsList(
      els.pagesBreakdown,
      (data.pageBreakdown || []).map((p) => ({
        label: PAGE_LABELS[p.page] || p.page,
        value: p.seconds,
        display: formatDuration(p.seconds) + ' (' + p.pct + '%)',
      })),
      'No view time recorded in this window.'
    );
  };

  const loadMetrics = async () => {
    setError(els.metricsError, '');
    els.refreshMetrics.disabled = true;
    els.metricsMeta.textContent = 'Loading activity metrics…';
    try {
      state.metrics = await api('/api/admin/metrics?days=' + encodeURIComponent(state.metricsDays));
      renderMetrics();
    } catch (err) {
      setError(els.metricsError, err.message || 'Could not load activity metrics.');
      els.metricsMeta.textContent = 'Could not load metrics';
    } finally {
      els.refreshMetrics.disabled = false;
    }
  };

  const renderUser = (record) => {
    state.user = record;
    show(els.userPanel, true);
    fillAccount(record);
    fillProfile(record.profile);
    fillPreferences(record.profile);
    fillLoyalty(record.profile);
    renderTodos(record.todos);
    renderSessions(record.sessions);
    renderUsersList();
  };

  const lookup = async (query) => {
    setError(els.lookupError, '');
    const record = await api('/api/admin/users?q=' + encodeURIComponent(query));
    renderUser(record);
  };

  const enterWorkspace = async (user) => {
    state.token = await user.getIdToken();
    const me = await api('/api/admin/me');
    els.adminIdentity.textContent = me.email || me.uid;
    show(els.signinPanel, false);
    show(els.workspace, true);
    show(els.sessionBar, true);
    await Promise.all([loadMetrics(), loadUsers()]);
  };

  const boot = async () => {
    const status = await fetch('/api/admin/status').then((r) => r.json());
    if (!status.adminApiConfigured || !status.allowlistConfigured || !status.publicConfigAvailable) {
      show(els.setupPanel, true);
      show(els.signinPanel, false);
      const missing = [];
      if (!status.allowlistConfigured) missing.push('ADMIN_ALLOWLIST with an allowed Google email or Firebase UID');
      if (!status.adminApiConfigured) missing.push('FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS');
      if (!status.publicConfigAvailable) missing.push('Firebase web config for Google sign-in');
      els.setupCopy.textContent = 'Set ' + missing.join('; ') + '. Credentials stay on the server.';
      return;
    }

    const config = await fetch('/api/admin/public-config').then((r) => r.json());
    firebase.initializeApp(config);
    firebase.auth().onAuthStateChanged(async (user) => {
      if (!user) {
        state.token = null;
        show(els.workspace, false);
        show(els.sessionBar, false);
        show(els.signinPanel, true);
        return;
      }
      try {
        await enterWorkspace(user);
      } catch (err) {
        setError(els.signinError, err.message);
        show(els.signinPanel, true);
        show(els.workspace, false);
        if (err.status === 403) {
          await firebase.auth().signOut();
        }
      }
    });
  };

  document.getElementById('sign-in').addEventListener('click', async () => {
    setError(els.signinError, '');
    try {
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await firebase.auth().signInWithPopup(provider);
    } catch (err) {
      setError(els.signinError, err.message || 'Google sign-in failed.');
    }
  });

  document.getElementById('sign-out').addEventListener('click', async () => {
    await firebase.auth().signOut();
  });

  els.refreshMetrics.addEventListener('click', () => {
    loadMetrics();
  });

  els.metricsWindow.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-days]');
    if (!btn) return;
    state.metricsDays = btn.dataset.days;
    els.metricsWindow.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    loadMetrics();
  });

  els.trendMetric.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-metric]');
    if (!btn) return;
    state.trendMetric = btn.dataset.metric;
    els.trendMetric.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    renderTrendChart();
  });

  els.refreshUsers.addEventListener('click', () => {
    loadUsers({ append: false });
  });

  els.loadMoreUsers.addEventListener('click', () => {
    loadUsers({ append: true });
  });

  els.lookupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await lookup(els.lookupQuery.value);
      setStatus('User loaded.');
    } catch (err) {
      setError(els.lookupError, err.message);
    }
  });

  els.profileForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await api('/api/admin/users/' + encodeURIComponent(state.user.auth.uid) + '/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: els.profileForm.displayName.value,
          tagline: els.profileForm.tagline.value,
          timezone: els.profileForm.timezone.value,
        }),
      });
      setStatus('Profile saved and updatedAt bumped.');
      await lookup(state.user.auth.uid);
    } catch (err) {
      setStatus(err.message);
    }
  });

  els.preferencesForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = els.preferencesForm;
    try {
      await api('/api/admin/users/' + encodeURIComponent(state.user.auth.uid) + '/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          customTimeSeconds: Number(form.customTimeSeconds.value),
          dailyGoalMinutes: Number(form.dailyGoalMinutes.value),
          coffeeShopImageId: form.coffeeShopImageId.value,
          selectedSongIndex: Number(form.selectedSongIndex.value),
          musicVolume: Number(form.musicVolume.value),
          musicMuted: form.musicMuted.checked,
          darkMode: form.darkMode.checked,
          chimeType: form.chimeType.value,
          showProgressCup: form.showProgressCup.checked,
          ambientLighting: form.ambientLighting.checked,
          wakeLockEnabled: form.wakeLockEnabled.checked,
          ambientVolumes: {
            rain: Number(form.rain.value),
            cafe: Number(form.cafe.value),
            vinyl: Number(form.vinyl.value),
            fireplace: Number(form.fireplace.value),
          },
          cycleSettings: {
            sessionsPerCycle: Number(form.sessionsPerCycle.value),
            autoStartBreaks: form.autoStartBreaks.checked,
            autoStartFocus: form.autoStartFocus.checked,
          },
        }),
      });
      setStatus('Preferences saved and updatedAt bumped.');
      await lookup(state.user.auth.uid);
    } catch (err) {
      setStatus(err.message);
    }
  });

  els.loyaltyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await api('/api/admin/users/' + encodeURIComponent(state.user.auth.uid) + '/loyalty', {
        method: 'PATCH',
        body: JSON.stringify({
          totalStamps: Number(els.loyaltyForm.totalStamps.value),
          completedCards: Number(els.loyaltyForm.completedCards.value),
          selectedDrinkId: els.loyaltyForm.selectedDrinkId.value,
        }),
      });
      setStatus('Loyalty saved and updatedAt bumped.');
      await lookup(state.user.auth.uid);
    } catch (err) {
      setStatus(err.message);
    }
  });

  boot().catch((err) => {
    show(els.setupPanel, true);
    els.setupCopy.textContent = err.message || 'Could not start the admin backoffice.';
  });
})();

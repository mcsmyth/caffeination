(function () {
  const state = {
    token: null,
    user: null,
  };

  const els = {
    setupPanel: document.getElementById('setup-panel'),
    setupCopy: document.getElementById('setup-copy'),
    signinPanel: document.getElementById('signin-panel'),
    signinError: document.getElementById('signin-error'),
    workspace: document.getElementById('workspace'),
    sessionBar: document.getElementById('session-bar'),
    adminIdentity: document.getElementById('admin-identity'),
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
    const rows = [
      ['UID', auth.uid || ''],
      ['Email', auth.email || profile.email || ''],
      ['Auth created', auth.createdAt || ''],
      ['Last sign-in', auth.lastSignInAt || ''],
      ['Disabled', auth.disabled ? 'yes' : 'no'],
      ['Profile updated', profile.updatedAt ? new Date(profile.updatedAt).toISOString() : 'No cloud profile'],
    ];
    els.accountDetails.innerHTML = rows
      .map(([label, value]) => '<dt>' + label + '</dt><dd>' + String(value) + '</dd>')
      .join('');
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

  const renderUser = (record) => {
    state.user = record;
    show(els.userPanel, true);
    fillAccount(record);
    fillProfile(record.profile);
    fillPreferences(record.profile);
    fillLoyalty(record.profile);
    renderTodos(record.todos);
    renderSessions(record.sessions);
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

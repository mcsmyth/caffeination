import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Music,
  Moon,
  Sun,
  Target,
  Bell,
  BellOff,
  Repeat,
  Volume2,
  CloudRain,
  Coffee,
  Disc3,
  Flame,
  Sparkles,
  Upload,
  Download,
  FileSpreadsheet,
  Monitor,
  Sunrise,
  Database,
  Cloud,
  User as UserIcon,
  Lock,
} from 'lucide-react';
import { COFFEE_SHOP_IMAGES, getCoffeeShopImageUrl } from '../../config/coffeeShopImages';
import { MUSIC_PLAYLIST } from '../../config/musicPlaylist';
import { useAuth } from '../../contexts/AuthContext';
import { getFeatureAccess } from '../../utils/featureAccess';
import {
  CycleSettings,
  getAmbientLightingEnabled,
  getCycleSettings,
  getMusicVolume,
  getSelectedCoffeeShopImageId,
  getSelectedSongIndex,
  getShowProgressCup,
  setAmbientLightingEnabled,
  setCycleSettings,
  setMusicVolume,
  setSelectedCoffeeShopImageId,
  setSelectedSongIndex,
  setShowProgressCup,
} from '../../utils/settingsUtils';
import { saveDarkModePreference } from '../../utils/darkModeUtils';
import { getDailyGoalMinutes, setDailyGoalMinutes } from '../../utils/goalsUtils';
import {
  getDesktopNotificationsEnabled,
  getNotificationPermission,
  isNotificationSupported,
  setDesktopNotificationsEnabled,
} from '../../utils/notificationUtils';
import {
  CHIME_OPTIONS,
  ChimeType,
  getSelectedChime,
  playCompletionChime,
  setSelectedChime,
} from '../../utils/chimeUtils';
import {
  AMBIENT_TRACKS,
  AmbientTrackId,
  AmbientVolumes,
  getAmbientVolumes,
  hasActiveAmbientTracks,
  setAmbientVolume,
} from '../../utils/ambientSoundEngine';
import {
  getWakeLockEnabled,
  isWakeLockSupported,
  setWakeLockEnabled,
} from '../../utils/wakeLockUtils';
import {
  downloadJsonBackup,
  downloadSessionsCsv,
  importBackupJson,
} from '../../utils/dataPortabilityUtils';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  setIsDarkMode: (isDarkMode: boolean) => void;
  onOpenProfile?: () => void;
  onOpenSignIn?: () => void;
}

const AMBIENT_ICONS: Record<AmbientTrackId, React.ComponentType<{ className?: string }>> = {
  rain: CloudRain,
  cafe: Coffee,
  vinyl: Disc3,
  fireplace: Flame,
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  isDarkMode,
  setIsDarkMode,
  onOpenProfile,
  onOpenSignIn,
}) => {
  const {
    user,
    profile,
    isConfigured: isCloudConfigured,
    syncState,
    signInWithGoogle,
  } = useAuth();
  const handleSignInClick = () => {
    if (onOpenSignIn) {
      onOpenSignIn();
    } else {
      void signInWithGoogle();
    }
  };
  const [selectedImageId, setSelectedImageId] = useState<string>(getSelectedCoffeeShopImageId);
  const [selectedSongIndex, setSelectedSongIndexState] = useState<number>(() =>
    getSelectedSongIndex(MUSIC_PLAYLIST.length)
  );
  const [musicVolume, setMusicVolumeState] = useState<number>(getMusicVolume);
  const [dailyGoal, setDailyGoal] = useState<number>(getDailyGoalMinutes);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(getDesktopNotificationsEnabled);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(
    getNotificationPermission
  );
  const [cycleSettings, setCycleSettingsState] = useState<CycleSettings>(getCycleSettings);
  const [selectedChime, setSelectedChimeState] = useState<ChimeType>(getSelectedChime);
  const [ambientVolumes, setAmbientVolumesState] = useState<AmbientVolumes>(getAmbientVolumes);
  const [wakeLockEnabled, setWakeLockEnabledState] = useState<boolean>(getWakeLockEnabled);
  const [showProgressCup, setShowProgressCupState] = useState<boolean>(getShowProgressCup);
  const [ambientLighting, setAmbientLightingState] = useState<boolean>(getAmbientLightingEnabled);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedImageId(getSelectedCoffeeShopImageId());
    setSelectedSongIndexState(getSelectedSongIndex(MUSIC_PLAYLIST.length));
    setMusicVolumeState(getMusicVolume());
    setDailyGoal(getDailyGoalMinutes());
    setNotificationsEnabled(getDesktopNotificationsEnabled());
    setNotificationPermission(getNotificationPermission());
    setCycleSettingsState(getCycleSettings());
    setSelectedChimeState(getSelectedChime());
    setAmbientVolumesState(getAmbientVolumes());
    setWakeLockEnabledState(getWakeLockEnabled());
    setShowProgressCupState(getShowProgressCup());
    setAmbientLightingState(getAmbientLightingEnabled());
    setStatusMessage(null);
  }, [isOpen]);

  const handleDailyGoalChange = (minutes: number) => {
    setDailyGoal(minutes);
    setDailyGoalMinutes(minutes);
  };

  const handleNotificationsToggle = async () => {
    const next = await setDesktopNotificationsEnabled(!notificationsEnabled);
    setNotificationsEnabled(next);
    setNotificationPermission(getNotificationPermission());
  };

  const handleWakeLockToggle = () => {
    const next = !wakeLockEnabled;
    setWakeLockEnabledState(next);
    setWakeLockEnabled(next);
  };

  const handleProgressCupToggle = () => {
    const next = !showProgressCup;
    setShowProgressCupState(next);
    setShowProgressCup(next);
  };

  const handleAmbientLightingToggle = () => {
    const next = !ambientLighting;
    setAmbientLightingState(next);
    setAmbientLightingEnabled(next);
  };

  const handleCycleChange = (updates: Partial<CycleSettings>) => {
    const next = setCycleSettings(updates);
    setCycleSettingsState(next);
  };

  const handleChimeSelect = (chime: ChimeType) => {
    setSelectedChimeState(chime);
    setSelectedChime(chime);
    if (chime !== 'none') {
      playCompletionChime(chime);
    }
  };

  const handleMusicVolumeChange = (value: number) => {
    setMusicVolumeState(value);
    setMusicVolume(value);
  };

  const handleAmbientChange = (trackId: AmbientTrackId, value: number) => {
    const next = setAmbientVolume(trackId, value);
    setAmbientVolumesState(next);
  };

  const handleResetAmbience = () => {
    let next = ambientVolumes;
    AMBIENT_TRACKS.forEach((track) => {
      next = setAmbientVolume(track.id, 0);
    });
    setAmbientVolumesState(next);
  };

  const handleImageSelect = (imageId: string) => {
    setSelectedImageId(imageId);
    setSelectedCoffeeShopImageId(imageId);
    
    // Dispatch event so CoffeeMug component can update
    window.dispatchEvent(new CustomEvent('coffeeShopImageChanged'));
  };

  const handleBackupImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = importBackupJson(text);
      setDailyGoal(getDailyGoalMinutes());
      setCycleSettingsState(getCycleSettings());
      setMusicVolumeState(getMusicVolume());
      setSelectedChimeState(getSelectedChime());
      setSelectedImageId(getSelectedCoffeeShopImageId());
      setStatusMessage({
        type: 'success',
        text: `Imported ${result.sessionsImported} session(s) and ${result.todosImported} task(s).`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not import backup.',
      });
    }
  };

  const handleSongSelect = (songIndex: number) => {
    setSelectedSongIndexState(songIndex);
    setSelectedSongIndex(songIndex);
  };

  const handleDarkModeToggle = () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    saveDarkModePreference(newMode);
  };

  if (!isOpen) return null;

  const notificationsSupported = isNotificationSupported();
  const notificationsDenied = notificationPermission === 'denied';
  const wakeLockSupported = isWakeLockSupported();
  const ambienceActive = hasActiveAmbientTracks(ambientVolumes);

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Settings Panel */}
      <div
        className="fixed top-0 right-0 h-full z-50 
                   bg-white dark:bg-gray-900 shadow-2xl
                   w-full sm:w-96 max-w-sm
                   transform transition-transform duration-300 ease-in-out
                   overflow-y-auto"
      >
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-200">
              Settings
            </h2>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-400 transition-colors"
              aria-label="Close settings"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Account & Cloud Sync */}
          {isCloudConfigured && (
            <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Cloud className="w-5 h-5 text-emerald-500" />
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                    Account &amp; Sync
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                  <Lock className="w-2.5 h-2.5" />
                  {user ? 'Private' : 'Free Mode'}
                </span>
              </div>

              {user ? (
                <div className="rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 p-3.5 space-y-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={profile?.displayName || 'Account'}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
                        <UserIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {profile?.displayName || user.displayName || 'Coffee Focus User'}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {user.email}
                      </p>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5 capitalize">
                        Cloud sync: {syncState}
                      </p>
                    </div>
                  </div>
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                    >
                      Manage Private Profile &amp; Sync
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 p-3.5 space-y-2.5">
                  <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                    Sign in with Google to unlock <strong>Focus Analytics</strong>,{' '}
                    <strong>streaks</strong>, <strong>daily focus goals</strong>, and private cloud
                    sync across devices.
                  </p>
                  <button
                    type="button"
                    onClick={handleSignInClick}
                    className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                  >
                    Sign in with Google
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Dark Mode Toggle */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {isDarkMode ? (
                  <Moon className="w-5 h-5 text-blue-500" />
                ) : (
                  <Sun className="w-5 h-5 text-amber-500" />
                )}
                <div>
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                    Dark Mode
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {isDarkMode ? 'Dark theme enabled' : 'Light theme enabled'}
                  </p>
                </div>
              </div>

              {/* Toggle Switch */}
              <button
                onClick={handleDarkModeToggle}
                className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                  isDarkMode ? 'bg-blue-600' : 'bg-gray-300'
                }`}
                role="switch"
                aria-checked={isDarkMode}
                aria-label="Toggle dark mode"
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform duration-200 ${
                    isDarkMode ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Desktop Notifications Toggle */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {notificationsEnabled ? (
                  <Bell className="w-5 h-5 text-blue-500" />
                ) : (
                  <BellOff className="w-5 h-5 text-gray-400" />
                )}
                <div>
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                    Desktop Notifications
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {!notificationsSupported
                      ? 'Not supported in this browser'
                      : notificationsDenied
                        ? 'Blocked in browser settings'
                        : notificationsEnabled
                          ? 'Alert when a session ends'
                          : 'Off — enable for tab alerts'}
                  </p>
                </div>
              </div>

              <button
                onClick={handleNotificationsToggle}
                disabled={!notificationsSupported || notificationsDenied}
                className={`relative inline-flex h-8 w-14 flex-shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed ${
                  notificationsEnabled ? 'bg-blue-600' : 'bg-gray-300'
                }`}
                role="switch"
                aria-checked={notificationsEnabled}
                aria-label="Toggle desktop notifications"
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform duration-200 ${
                    notificationsEnabled ? 'translate-x-7' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Pomodoro Cycle Automation */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700 space-y-4">
            <div className="flex items-center gap-3">
              <Repeat className="w-5 h-5 text-amber-500" />
              <div>
                <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                  Pomodoro Cycle
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Long break every {cycleSettings.sessionsPerCycle} focus sessions
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {[2, 3, 4, 5, 6].map((count) => {
                const selected = cycleSettings.sessionsPerCycle === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => handleCycleChange({ sessionsPerCycle: count })}
                    className={`flex-1 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${
                      selected
                        ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                        : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-amber-400'
                    }`}
                    aria-pressed={selected}
                    aria-label={`${count} sessions before long break`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Auto-start breaks
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Begin break right after a focus session
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCycleChange({ autoStartBreaks: !cycleSettings.autoStartBreaks })
                  }
                  className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    cycleSettings.autoStartBreaks ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'
                  }`}
                  role="switch"
                  aria-checked={cycleSettings.autoStartBreaks}
                  aria-label="Auto-start breaks"
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-200 ${
                      cycleSettings.autoStartBreaks ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Auto-start next focus
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Begin focus right after a break finishes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCycleChange({ autoStartFocus: !cycleSettings.autoStartFocus })
                  }
                  className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    cycleSettings.autoStartFocus ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'
                  }`}
                  role="switch"
                  aria-checked={cycleSettings.autoStartFocus}
                  aria-label="Auto-start next focus session"
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-200 ${
                      cycleSettings.autoStartFocus ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Daily Focus Goal (Signed-In Feature) */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-3">
                <Target className="w-5 h-5 text-blue-500" />
                <div>
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                    Daily Focus Goal
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {getFeatureAccess(Boolean(user)).dailyGoals
                      ? `${dailyGoal} minutes per day`
                      : 'Track daily targets & streaks'}
                  </p>
                </div>
              </div>
              {!getFeatureAccess(Boolean(user)).dailyGoals && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                  <Lock className="w-2.5 h-2.5" />
                  Sign in
                </span>
              )}
            </div>

            {getFeatureAccess(Boolean(user)).dailyGoals ? (
              <>
                <input
                  type="range"
                  min={15}
                  max={480}
                  step={15}
                  value={dailyGoal}
                  onChange={(e) => handleDailyGoalChange(parseInt(e.target.value, 10))}
                  className="w-full accent-blue-500"
                  aria-label="Daily focus goal in minutes"
                />
                <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
                  <span>15m</span>
                  <span>8h</span>
                </div>
              </>
            ) : (
              <div className="rounded-lg bg-gray-50 dark:bg-gray-800/70 border border-dashed border-gray-300 dark:border-gray-700 p-3 flex items-center justify-between gap-3">
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Sign in with Google to set daily focus goals, track streaks, and view analytics.
                </p>
                {isCloudConfigured && (
                  <button
                    type="button"
                    onClick={handleSignInClick}
                    className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white flex-shrink-0 transition-colors"
                  >
                    Unlock
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Completion Chime */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                  Completion Chime
                </h3>
              </div>
              {selectedChime !== 'none' && (
                <button
                  type="button"
                  onClick={() => playCompletionChime(selectedChime)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Preview
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {CHIME_OPTIONS.map((option) => {
                const isSelected = selectedChime === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleChimeSelect(option.id)}
                    className={`text-left p-2.5 rounded-lg border-2 transition-all ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 bg-white dark:bg-gray-800'
                    }`}
                    aria-pressed={isSelected}
                  >
                    <p
                      className={`text-sm font-medium ${
                        isSelected
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-gray-800 dark:text-gray-200'
                      }`}
                    >
                      {option.label}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Café Ambience Mixer */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Coffee className="w-5 h-5 text-amber-500" />
                <div>
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                    Café Ambience
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Plays alongside lofi music while timer runs
                  </p>
                </div>
              </div>
              {ambienceActive && (
                <button
                  type="button"
                  onClick={handleResetAmbience}
                  className="text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  Mute all
                </button>
              )}
            </div>

            <div className="space-y-3">
              {AMBIENT_TRACKS.map((track) => {
                const Icon = AMBIENT_ICONS[track.id];
                const volPct = Math.round((ambientVolumes[track.id] ?? 0) * 100);
                return (
                  <div key={track.id} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-gray-700 dark:text-gray-300 font-medium">
                        <Icon className="w-4 h-4 text-amber-500" />
                        {track.label}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                        {volPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={volPct}
                      onChange={(e) =>
                        handleAmbientChange(track.id, parseInt(e.target.value, 10) / 100)
                      }
                      className="w-full accent-amber-500"
                      aria-label={`${track.label} volume`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Music Selection & Volume */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-3 flex items-center gap-2">
              <Music className="w-5 h-5" />
              Background Music
            </h3>

            {/* Volume Slider */}
            <div className="mb-4 p-3 rounded-lg bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700">
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-300">
                  <Volume2 className="w-4 h-4 text-blue-500" />
                  Music Volume
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                  {Math.round(musicVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => handleMusicVolumeChange(parseInt(e.target.value, 10) / 100)}
                className="w-full accent-blue-500"
                aria-label="Background music volume"
              />
            </div>

            <div className="space-y-2">
              {MUSIC_PLAYLIST.map((song, index) => {
                const isSelected = selectedSongIndex === index;
                return (
                  <button
                    key={index}
                    onClick={() => handleSongSelect(index)}
                    className={`w-full text-left rounded-lg border-2 transition-all duration-200 p-3 ${
                      isSelected
                        ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-800 bg-blue-50 dark:bg-blue-900/20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 bg-white dark:bg-gray-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate ${
                          isSelected
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-gray-700 dark:text-gray-300'
                        }`}>
                          {song.title || song.filename}
                        </p>
                        {isSelected && (
                          <p className="text-xs text-blue-500 dark:text-blue-400 mt-1">
                            Currently selected
                          </p>
                        )}
                      </div>
                      {isSelected && (
                        <div className="ml-3 bg-blue-500 text-white rounded-full p-1">
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Atmosphere & Experience */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700 space-y-4">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
              Experience &amp; Atmosphere
            </h3>

            {/* Animated Coffee Progress Cup */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Coffee className="w-5 h-5 text-amber-500 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Brew Progress Cup
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Animated mug fills as you focus
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleProgressCupToggle}
                className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  showProgressCup ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'
                }`}
                role="switch"
                aria-checked={showProgressCup}
                aria-label="Toggle brew progress cup"
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-200 ${
                    showProgressCup ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Time-of-Day Ambient Lighting */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Sunrise className="w-5 h-5 text-orange-500 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Time-of-Day Lighting
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Subtle morning, sunset &amp; night scene tint
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleAmbientLightingToggle}
                className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  ambientLighting ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'
                }`}
                role="switch"
                aria-checked={ambientLighting}
                aria-label="Toggle time-of-day scene lighting"
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-200 ${
                    ambientLighting ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Keep Screen Awake (Wake Lock) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Monitor className="w-5 h-5 text-blue-500 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Keep Screen Awake
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {wakeLockSupported
                      ? 'Prevent display sleep while running'
                      : 'Not supported in this browser'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleWakeLockToggle}
                disabled={!wakeLockSupported}
                className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-40 disabled:cursor-not-allowed ${
                  wakeLockEnabled && wakeLockSupported ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'
                }`}
                role="switch"
                aria-checked={wakeLockEnabled && wakeLockSupported}
                aria-label="Toggle keep screen awake"
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-200 ${
                    wakeLockEnabled && wakeLockSupported ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Coffee Shop Scene Selection */}
          <div className="mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                Coffee Shop Scene
              </h3>
            </div>

            <div className="space-y-3">
              {COFFEE_SHOP_IMAGES.map((image) => {
                const isSelected = selectedImageId === image.id;
                return (
                  <button
                    key={image.id}
                    onClick={() => handleImageSelect(image.id)}
                    className={`w-full text-left rounded-lg border-2 transition-all duration-200 overflow-hidden ${
                      isSelected
                        ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-800'
                        : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                    }`}
                  >
                    {/* Image Preview */}
                    <div className="relative w-full h-32 bg-gray-100 dark:bg-gray-800">
                      <img
                        src={getCoffeeShopImageUrl(image.filename)}
                        alt={image.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          // Hide broken images
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                      {isSelected && (
                        <div className="absolute top-2 right-2 bg-blue-500 text-white rounded-full p-1">
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        </div>
                      )}
                    </div>
                    {/* Image Name */}
                    <div className="p-3 bg-white dark:bg-gray-800">
                      <p className={`font-medium ${
                        isSelected
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-gray-700 dark:text-gray-300'
                      }`}>
                        {image.name}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Data & Backup Portability */}
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-5 h-5 text-blue-500" />
              <div>
                <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                  Data &amp; Backup
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {user
                    ? 'Synced privately to your Google account + local copy'
                    : 'Stored locally in your browser'}
                </p>
              </div>
            </div>

            {statusMessage && (
              <div
                className={`mb-3 px-3 py-2 rounded-lg text-xs font-medium ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                }`}
                role="status"
              >
                {statusMessage.text}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={downloadJsonBackup}
                className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 transition-colors"
              >
                <Download className="w-4 h-4 text-blue-500" />
                <span>Export JSON Backup</span>
              </button>

              <button
                type="button"
                onClick={downloadSessionsCsv}
                className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                <span>Export Sessions CSV</span>
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors"
              >
                <Upload className="w-4 h-4 text-amber-500" />
                <span>Import JSON Backup</span>
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleBackupImport}
                className="hidden"
                aria-label="Import JSON backup file"
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

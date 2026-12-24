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
  Cloud,
  User as UserIcon,
  Lock,
  Check,
  ChevronRight,
  MessageSquareHeart,
  Smartphone,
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
import { isMetricsEnabled, setMetricsEnabled } from '../../utils/metricsUtils';
import { FeedbackModalTab } from './FeedbackWaitlistModal';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  setIsDarkMode: (isDarkMode: boolean) => void;
  onOpenProfile?: () => void;
  onOpenSignIn?: () => void;
  onOpenFeedback?: (tab: FeedbackModalTab) => void;
}

type SettingsTab = 'timer' | 'audio' | 'account';

const AMBIENT_ICONS: Record<AmbientTrackId, React.ComponentType<{ className?: string }>> = {
  rain: CloudRain,
  cafe: Coffee,
  vinyl: Disc3,
  fireplace: Flame,
};

interface HigSwitchProps {
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  label: string;
}

const HigSwitch: React.FC<HigSwitchProps> = ({ checked, onToggle, disabled = false, label }) => (
  <button
    type="button"
    onClick={onToggle}
    disabled={disabled}
    role="switch"
    aria-checked={checked}
    aria-label={label}
    className={`relative inline-flex h-[31px] w-[51px] flex-shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-amber-500/70 focus:ring-offset-2 dark:focus:ring-offset-[#1c1c1e] disabled:opacity-40 disabled:cursor-not-allowed ${
      checked ? 'bg-[#34c759]' : 'bg-gray-300 dark:bg-[#39393d]'
    }`}
  >
    <span
      className={`inline-block h-[27px] w-[27px] transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
      }`}
    />
  </button>
);

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  isDarkMode,
  setIsDarkMode,
  onOpenProfile,
  onOpenSignIn,
  onOpenFeedback,
}) => {
  const {
    user,
    profile,
    isConfigured: isCloudConfigured,
    syncState,
    signInWithGoogle,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<SettingsTab>('timer');
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [selectedImageId, setSelectedImageId] = useState<string>(getSelectedCoffeeShopImageId);
  const [selectedSongIndex, setSelectedSongIndexState] = useState<number>(() =>
    getSelectedSongIndex(MUSIC_PLAYLIST.length)
  );
  const [musicVolume, setMusicVolumeState] = useState<number>(getMusicVolume);
  const [dailyGoal, setDailyGoal] = useState<number>(getDailyGoalMinutes);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    getDesktopNotificationsEnabled
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(getNotificationPermission);
  const [cycleSettings, setCycleSettingsState] = useState<CycleSettings>(getCycleSettings);
  const [selectedChime, setSelectedChimeState] = useState<ChimeType>(getSelectedChime);
  const [ambientVolumes, setAmbientVolumesState] = useState<AmbientVolumes>(getAmbientVolumes);
  const [wakeLockEnabled, setWakeLockEnabledState] = useState<boolean>(getWakeLockEnabled);
  const [showProgressCup, setShowProgressCupState] = useState<boolean>(getShowProgressCup);
  const [ambientLighting, setAmbientLightingState] = useState<boolean>(getAmbientLightingEnabled);
  const [metricsEnabled, setMetricsEnabledState] = useState<boolean>(isMetricsEnabled);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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
    setMetricsEnabledState(isMetricsEnabled());
    setStatusMessage(null);
  }, [isOpen]);

  const handleSignInClick = () => {
    if (onOpenSignIn) {
      onOpenSignIn();
    } else {
      void signInWithGoogle();
    }
  };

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

  const access = getFeatureAccess(Boolean(user));
  const notificationsSupported = isNotificationSupported();
  const notificationsDenied = notificationPermission === 'denied';
  const wakeLockSupported = isWakeLockSupported();
  const ambienceActive = hasActiveAmbientTracks(ambientVolumes);

  const handleSelectTab = (tabId: SettingsTab) => {
    setActiveTab(tabId);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'timer', label: 'Timer' },
    { id: 'audio', label: 'Audio & Scene' },
    { id: 'account', label: 'Account' },
  ];

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Apple HIG Inset-Grouped Settings Sheet */}
      <div
        className="fixed top-0 right-0 h-full z-50 bg-[#f2f2f7] dark:bg-[#000000] shadow-2xl border-l border-black/10 dark:border-white/10 w-full sm:w-[410px] max-w-full flex flex-col animate-in slide-in-from-right duration-200"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
      >
        {/* Sticky Translucent Header + HIG Segmented Control */}
        <div className="sticky top-0 z-10 px-5 pt-5 pb-3.5 bg-[#f2f2f7]/90 dark:bg-[#000000]/90 backdrop-blur-xl border-b border-black/5 dark:border-white/10 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[22px] font-bold tracking-tight text-gray-900 dark:text-white">
              Settings
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center justify-center w-11 h-11 -mr-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500/70"
              aria-label="Close settings"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Apple HIG 3-Tab Segmented Control */}
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/[0.07] dark:bg-white/[0.12]"
            role="tablist"
            aria-label="Settings sections"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`min-h-[36px] px-1.5 rounded-lg text-[12px] sm:text-[13px] font-semibold whitespace-nowrap transition-all focus:outline-none focus:ring-2 focus:ring-amber-500/70 ${
                    selected
                      ? 'bg-white dark:bg-[#2c2c2e] text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
          {/* ── TAB 1: TIMER & EXPERIENCE ── */}
          {activeTab === 'timer' && (
            <>
              {/* Pomodoro Cycle Group */}
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                  Pomodoro Cycle
                </h3>
                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 divide-y divide-gray-200/80 dark:divide-white/10 overflow-hidden">
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Repeat className="w-4 h-4 text-amber-500" />
                        <span className="text-[15px] font-medium text-gray-900 dark:text-white">
                          Long Break Interval
                        </span>
                      </div>
                      <span className="text-[13px] text-gray-500 dark:text-gray-400 tabular-nums">
                        Every {cycleSettings.sessionsPerCycle} sessions
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[2, 3, 4, 5, 6].map((count) => {
                        const selected = cycleSettings.sessionsPerCycle === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => handleCycleChange({ sessionsPerCycle: count })}
                            className={`min-h-[38px] rounded-xl text-sm font-semibold transition-all ${
                              selected
                                ? 'bg-amber-500 text-white shadow-sm'
                                : 'bg-gray-100 dark:bg-[#2c2c2e] text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#3a3a3c]'
                            }`}
                            aria-pressed={selected}
                            aria-label={`${count} sessions before long break`}
                          >
                            {count}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                    <div>
                      <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                        Auto-Start Breaks
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Begin break automatically after focus
                      </p>
                    </div>
                    <HigSwitch
                      checked={cycleSettings.autoStartBreaks}
                      onToggle={() =>
                        handleCycleChange({ autoStartBreaks: !cycleSettings.autoStartBreaks })
                      }
                      label="Auto-start breaks"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                    <div>
                      <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                        Auto-Start Next Focus
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Begin focus automatically after break
                      </p>
                    </div>
                    <HigSwitch
                      checked={cycleSettings.autoStartFocus}
                      onToggle={() =>
                        handleCycleChange({ autoStartFocus: !cycleSettings.autoStartFocus })
                      }
                      label="Auto-start next focus session"
                    />
                  </div>
                </div>
              </section>

              {/* Daily Focus Goal */}
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                  Daily Focus Goal
                </h3>
                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 p-4">
                  {access.dailyGoals ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2.5 text-[15px] font-medium text-gray-900 dark:text-white">
                          <Target className="w-4 h-4 text-amber-500" />
                          Daily Target
                        </span>
                        <span className="text-sm font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                          {dailyGoal} min
                        </span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={480}
                        step={15}
                        value={dailyGoal}
                        onChange={(e) => handleDailyGoalChange(parseInt(e.target.value, 10))}
                        className="w-full accent-amber-500"
                        aria-label="Daily focus goal in minutes"
                      />
                      <div className="flex justify-between text-[11px] text-gray-400 tabular-nums">
                        <span>15m</span>
                        <span>4h</span>
                        <span>8h</span>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSignInClick}
                      disabled={!isCloudConfigured}
                      className="w-full flex items-center justify-between gap-3 text-left min-h-[44px] disabled:cursor-default"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Lock className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                            Daily Target &amp; Streaks
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            Sign in to track daily goals
                          </p>
                        </div>
                      </div>
                      {isCloudConfigured && (
                        <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                      )}
                    </button>
                  )}
                </div>
              </section>

              {/* Completion Chime */}
              <section>
                <div className="flex items-center justify-between px-3 mb-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Completion Chime
                  </h3>
                  {selectedChime !== 'none' && (
                    <button
                      type="button"
                      onClick={() => playCompletionChime(selectedChime)}
                      className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Preview
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 divide-y divide-gray-200/80 dark:divide-white/10 overflow-hidden">
                  {CHIME_OPTIONS.map((option) => {
                    const isSelected = selectedChime === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleChimeSelect(option.id)}
                        aria-pressed={isSelected}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[52px] text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Sparkles
                            className={`w-4 h-4 flex-shrink-0 ${
                              isSelected ? 'text-amber-500' : 'text-gray-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-[15px] font-medium text-gray-900 dark:text-white truncate">
                              {option.label}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                              {option.description}
                            </p>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-amber-500 flex-shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Display & Notifications */}
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                  Display &amp; System
                </h3>
                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 divide-y divide-gray-200/80 dark:divide-white/10 overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                    <div className="flex items-center gap-3">
                      {isDarkMode ? (
                        <Moon className="w-4 h-4 text-indigo-400" />
                      ) : (
                        <Sun className="w-4 h-4 text-amber-500" />
                      )}
                      <div>
                        <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                          Dark Mode
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {isDarkMode ? 'Dark sheets & dialogs' : 'Light sheets & dialogs'}
                        </p>
                      </div>
                    </div>
                    <HigSwitch
                      checked={isDarkMode}
                      onToggle={handleDarkModeToggle}
                      label="Toggle dark mode"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                    <div className="flex items-center gap-3">
                      {notificationsEnabled ? (
                        <Bell className="w-4 h-4 text-amber-500" />
                      ) : (
                        <BellOff className="w-4 h-4 text-gray-400" />
                      )}
                      <div>
                        <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                          Desktop Alerts
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {!notificationsSupported
                            ? 'Unsupported in this browser'
                            : notificationsDenied
                              ? 'Blocked in browser settings'
                              : notificationsEnabled
                                ? 'Notify when a session ends'
                                : 'Off'}
                        </p>
                      </div>
                    </div>
                    <HigSwitch
                      checked={notificationsEnabled}
                      onToggle={handleNotificationsToggle}
                      disabled={!notificationsSupported || notificationsDenied}
                      label="Toggle desktop notifications"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                    <div className="flex items-center gap-3">
                      <Coffee className="w-4 h-4 text-amber-500" />
                      <div>
                        <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                          Brew Progress Cup
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Live anime drink indicator while running
                        </p>
                      </div>
                    </div>
                    <HigSwitch
                      checked={showProgressCup}
                      onToggle={handleProgressCupToggle}
                      label="Toggle brew progress cup"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                    <div className="flex items-center gap-3">
                      <Sunrise className="w-4 h-4 text-orange-500" />
                      <div>
                        <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                          Time-of-Day Lighting
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Subtle morning, sunset &amp; night tint
                        </p>
                      </div>
                    </div>
                    <HigSwitch
                      checked={ambientLighting}
                      onToggle={handleAmbientLightingToggle}
                      label="Toggle time-of-day scene lighting"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                    <div className="flex items-center gap-3">
                      <Monitor className="w-4 h-4 text-blue-500" />
                      <div>
                        <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                          Keep Screen Awake
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {wakeLockSupported
                            ? 'Prevent display sleep while running'
                            : 'Not supported in this browser'}
                        </p>
                      </div>
                    </div>
                    <HigSwitch
                      checked={wakeLockEnabled && wakeLockSupported}
                      onToggle={handleWakeLockToggle}
                      disabled={!wakeLockSupported}
                      label="Toggle keep screen awake"
                    />
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ── TAB 2: AUDIO & SCENE ── */}
          {activeTab === 'audio' && (
            <>
              {/* Background Music */}
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                  Lofi Music
                </h3>
                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 divide-y divide-gray-200/80 dark:divide-white/10 overflow-hidden">
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 font-medium text-gray-900 dark:text-white">
                        <Volume2 className="w-4 h-4 text-amber-500" />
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
                      className="w-full accent-amber-500"
                      aria-label="Background music volume"
                    />
                  </div>

                  {MUSIC_PLAYLIST.map((song, index) => {
                    const isSelected = selectedSongIndex === index;
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleSongSelect(index)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Music
                            className={`w-4 h-4 flex-shrink-0 ${
                              isSelected ? 'text-amber-500' : 'text-gray-400'
                            }`}
                          />
                          <span
                            className={`text-[14px] truncate ${
                              isSelected
                                ? 'font-semibold text-gray-900 dark:text-white'
                                : 'font-medium text-gray-700 dark:text-gray-300'
                            }`}
                          >
                            {song.title || song.filename}
                          </span>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-amber-500 flex-shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Café Ambience Mixer */}
              <section>
                <div className="flex items-center justify-between px-3 mb-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Café Ambience
                  </h3>
                  {ambienceActive && (
                    <button
                      type="button"
                      onClick={handleResetAmbience}
                      className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Mute all
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 p-4 space-y-4">
                  {AMBIENT_TRACKS.map((track) => {
                    const Icon = AMBIENT_ICONS[track.id];
                    const volPct = Math.round((ambientVolumes[track.id] ?? 0) * 100);
                    return (
                      <div key={track.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-2 font-medium text-gray-900 dark:text-white">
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
              </section>

              {/* Coffee Shop Scene Picker (compact 2-column grid) */}
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                  Café Scene
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {COFFEE_SHOP_IMAGES.map((image) => {
                    const isSelected = selectedImageId === image.id;
                    return (
                      <button
                        key={image.id}
                        type="button"
                        onClick={() => handleImageSelect(image.id)}
                        className={`text-left rounded-2xl overflow-hidden bg-white dark:bg-[#1c1c1e] border-2 transition-all ${
                          isSelected
                            ? 'border-amber-500 shadow-md'
                            : 'border-transparent hover:border-gray-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="relative w-full h-24 bg-gray-200 dark:bg-gray-800">
                          <img
                            src={getCoffeeShopImageUrl(image.filename)}
                            alt={image.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                          {isSelected && (
                            <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center shadow">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="px-2.5 py-2">
                          <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                            {image.name}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* ── TAB 3: ACCOUNT & DATA ── */}
          {activeTab === 'account' && (
            <>
              {isCloudConfigured && (
                <section>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                    Account &amp; Cloud Sync
                  </h3>
                  <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 p-4">
                    {user ? (
                      <div className="space-y-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          {user.photoURL ? (
                            <img
                              src={user.photoURL}
                              alt={profile?.displayName || 'Account'}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-full object-cover flex-shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
                              <UserIcon className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-semibold text-gray-900 dark:text-white truncate">
                              {profile?.displayName || user.displayName || 'Coffee Focus User'}
                            </p>
                            {(user.email || profile?.email) && (
                              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                {user.email || profile?.email}
                              </p>
                            )}
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5 capitalize flex items-center gap-1">
                              <Cloud className="w-3 h-3" />
                              Private sync: {syncState}
                            </p>
                          </div>
                        </div>
                        {onOpenProfile && (
                          <button
                            type="button"
                            onClick={onOpenProfile}
                            className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                          >
                            Manage Profile &amp; Sync
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                            <Cloud className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                          </div>
                          <div>
                            <p className="text-[15px] font-semibold text-gray-900 dark:text-white">
                              Sign in to Caffeination
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                              Sync tasks, loyalty stamps, custom timers, streaks, and analytics
                              privately across your devices with Google or GitHub.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleSignInClick}
                          className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                        >
                          Sign In
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Data & Portability */}
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                  Data &amp; Backup
                </h3>

                {statusMessage && (
                  <div
                    className={`mb-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium ${
                      statusMessage.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                    }`}
                    role="status"
                  >
                    {statusMessage.text}
                  </div>
                )}

                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 divide-y divide-gray-200/80 dark:divide-white/10 overflow-hidden">
                  <button
                    type="button"
                    onClick={downloadJsonBackup}
                    className="w-full flex items-center justify-between px-4 py-3 min-h-[52px] text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <span className="flex items-center gap-3 text-[15px] font-medium text-gray-900 dark:text-white">
                      <Download className="w-4 h-4 text-blue-500" />
                      Export JSON Backup
                    </span>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </button>

                  <button
                    type="button"
                    onClick={downloadSessionsCsv}
                    className="w-full flex items-center justify-between px-4 py-3 min-h-[52px] text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <span className="flex items-center gap-3 text-[15px] font-medium text-gray-900 dark:text-white">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                      Export Sessions CSV
                    </span>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="w-full flex items-center justify-between px-4 py-3 min-h-[52px] text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <span className="flex items-center gap-3 text-[15px] font-medium text-gray-900 dark:text-white">
                      <Upload className="w-4 h-4 text-amber-500" />
                      Import JSON Backup
                    </span>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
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
                <p className="text-[11px] text-gray-500 dark:text-gray-400 px-3 mt-2">
                  {user
                    ? 'Your data is synced privately to your account with an offline local copy.'
                    : 'Stored locally on this device.'}
                </p>
              </section>

              {/* Feedback & iOS App Waitlist */}
              {onOpenFeedback && (
                <section>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                    Feedback &amp; iOS App
                  </h3>
                  <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 divide-y divide-gray-200/80 dark:divide-white/10 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onOpenFeedback('feedback')}
                      className="w-full flex items-center justify-between px-4 py-3 min-h-[52px] text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                    >
                      <span className="flex items-center gap-3 text-[15px] font-medium text-gray-900 dark:text-white">
                        <MessageSquareHeart className="w-4 h-4 text-amber-500" />
                        Send Feedback or Report Bug
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenFeedback('waitlist')}
                      className="w-full flex items-center justify-between px-4 py-3 min-h-[52px] text-left hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                    >
                      <span className="flex items-center gap-3 text-[15px] font-medium text-gray-900 dark:text-white">
                        <Smartphone className="w-4 h-4 text-blue-500" />
                        Join iOS App Waitlist ($1.99)
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </button>
                  </div>
                </section>
              )}

              {/* Privacy & Soft-Launch Usage Metrics */}
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-3 mb-2">
                  Privacy &amp; Usage Metrics
                </h3>
                <div className="rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/5 dark:border-white/10 overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[60px]">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-gray-900 dark:text-white">
                        Anonymous Usage Metrics
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                        Measures site visits, time on views &amp; feature usage to improve Caffeination. No task text, email, or PII is ever sent.
                      </p>
                    </div>
                    <HigSwitch
                      checked={metricsEnabled}
                      onToggle={() => {
                        const next = !metricsEnabled;
                        setMetricsEnabledState(next);
                        setMetricsEnabled(next);
                      }}
                      label="Share anonymous usage metrics"
                    />
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
};

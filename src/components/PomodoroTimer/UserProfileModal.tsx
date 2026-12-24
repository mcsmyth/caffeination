import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Cloud,
  CloudOff,
  Flame,
  Link2,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Trash2,
  UploadCloud,
  User as UserIcon,
  X,
  AlertCircle,
} from 'lucide-react';
import { AuthProviderId, useAuth } from '../../contexts/AuthContext';
import { getDefaultTimezone } from '../../sync/cloudSync';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const COMMON_TIMEZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
];

const formatTotalFocus = (totalSeconds: number): string => {
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
};

const formatMemberSince = (ms: number | undefined): string => {
  if (!ms) return 'Just joined';
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Member';
  }
};

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ isOpen, onClose }) => {
  const {
    user,
    profile,
    syncState,
    lastSyncedAt,
    authError,
    clearAuthError,
    linkedProviderIds,
    linkProvider,
    updateProfile,
    syncNow,
    pushLocalPreferences,
    signOutUser,
    deleteCloudAccountData,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [tagline, setTagline] = useState('');
  const [timezone, setTimezone] = useState(getDefaultTimezone);
  const [saving, setSaving] = useState(false);
  const [linkingProvider, setLinkingProvider] = useState<AuthProviderId | null>(null);
  const [statusNote, setStatusNote] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [clearLocalOnSignOut, setClearLocalOnSignOut] = useState(false);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const rawAvatarUrl = profile?.photoURL || user?.photoURL || '';

  useEffect(() => {
    setImgFailed(false);
  }, [rawAvatarUrl]);

  useEffect(() => {
    if (!isOpen) return;
    clearAuthError();
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setTagline(profile.tagline || '');
    setTimezone(profile.timezone || getDefaultTimezone());
    setStatusNote(null);
    setClearLocalOnSignOut(false);
    setConfirmDeleteStep(false);
  }, [isOpen, profile, clearAuthError]);

  if (!isOpen || !user) return null;

  const tzOptions = Array.from(new Set([timezone, getDefaultTimezone(), ...COMMON_TIMEZONES])).filter(
    Boolean
  );
  const avatarUrl = !imgFailed ? rawAvatarUrl : '';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setStatusNote({ type: 'error', text: 'Display name cannot be empty.' });
      return;
    }
    setSaving(true);
    setStatusNote(null);
    try {
      await updateProfile({
        displayName: trimmedName.slice(0, 100),
        tagline: tagline.trim().slice(0, 160),
        timezone: timezone.trim().slice(0, 100) || 'UTC',
      });
      setStatusNote({ type: 'success', text: 'Profile saved to cloud.' });
    } catch {
      setStatusNote({ type: 'error', text: 'Could not save profile. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncNow = async () => {
    setStatusNote(null);
    const ok = await syncNow();
    if (ok) {
      setStatusNote({ type: 'success', text: 'Cloud sync complete.' });
    }
  };

  const handlePushPrefs = async () => {
    setStatusNote(null);
    const ok = await pushLocalPreferences();
    if (ok) {
      setStatusNote({ type: 'success', text: 'This device’s settings were pushed to your account.' });
    }
  };

  const handleSignOut = async () => {
    await signOutUser(clearLocalOnSignOut);
    onClose();
  };

  const handleDeleteCloudData = async () => {
    setDeleting(true);
    setStatusNote(null);
    try {
      await deleteCloudAccountData();
      onClose();
    } catch {
      setStatusNote({ type: 'error', text: 'Could not delete cloud data. Please try again.' });
      setDeleting(false);
    }
  };

  const syncLabel =
    syncState === 'syncing'
      ? 'Syncing...'
      : syncState === 'synced'
        ? lastSyncedAt
          ? `Synced at ${new Date(lastSyncedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}`
          : 'Synced'
        : syncState === 'offline'
          ? 'Offline — changes queued locally'
          : syncState === 'error'
            ? 'Sync error'
            : 'Idle';

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-700 animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="User Profile and Cloud Sync"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 p-6 pb-4 border-b border-gray-200 dark:border-gray-800">
            <div className="flex items-center gap-3.5 min-w-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile?.displayName || 'Profile'}
                  onError={() => setImgFailed(true)}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover ring-2 ring-amber-400/60 flex-shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
                  <UserIcon className="w-7 h-7" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 truncate">
                    {profile?.displayName || user.displayName || 'Coffee Focus User'}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <Lock className="w-3 h-3" />
                    Private
                  </span>
                </div>
                {(user.email || profile?.email) && (
                  <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                    {user.email || profile?.email}
                  </p>
                )}
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                  Member since {formatMemberSince(profile?.createdAt)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              aria-label="Close profile modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            {/* Lifetime Stats */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200/80 dark:border-amber-800/60 p-3 text-center">
                <div className="flex items-center justify-center gap-1 text-amber-600 dark:text-amber-400 text-xs font-medium mb-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Focus Time</span>
                </div>
                <p className="text-lg font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                  {formatTotalFocus(profile?.stats?.totalFocusSeconds ?? 0)}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200/80 dark:border-blue-800/60 p-3 text-center">
                <div className="flex items-center justify-center gap-1 text-blue-600 dark:text-blue-400 text-xs font-medium mb-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>Sessions</span>
                </div>
                <p className="text-lg font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                  {profile?.stats?.totalSessions ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-orange-50 dark:bg-orange-900/20 border border-orange-200/80 dark:border-orange-800/60 p-3 text-center">
                <div className="flex items-center justify-center gap-1 text-orange-600 dark:text-orange-400 text-xs font-medium mb-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Best Streak</span>
                </div>
                <p className="text-lg font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                  {profile?.stats?.longestStreak ?? 0}d
                </p>
              </div>
            </div>

            {statusNote && (
              <div
                className={`px-3.5 py-2.5 rounded-xl text-xs font-medium border ${
                  statusNote.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                }`}
                role="status"
              >
                {statusNote.text}
              </div>
            )}

            {authError && (
              <div
                className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 flex items-center gap-2"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span className="break-words">{authError}</span>
              </div>
            )}

            {/* Editable Private Profile Form */}
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-display-name"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Display Name
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="Your name"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="profile-tagline"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Focus Tagline
                </label>
                <input
                  id="profile-tagline"
                  type="text"
                  maxLength={160}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="e.g., Deep work, one pour-over at a time"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-timezone"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Timezone (for streaks &amp; daily rollups)
                </label>
                <select
                  id="profile-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {tzOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-sm font-semibold transition-colors shadow-sm"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{saving ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </form>

            {/* Connected Sign-In Methods */}
            <div className="pt-4 border-t border-gray-200 dark:border-gray-800 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-200">
                <Link2 className="w-4 h-4 text-amber-500" />
                <span>Sign-In Methods</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Link multiple providers so you can sign into the same profile from any device.
              </p>
              <div className="space-y-2">
                {(
                  [
                    { id: 'google', firebaseId: 'google.com', label: 'Google' },
                    { id: 'github', firebaseId: 'github.com', label: 'GitHub' },
                  ] as const
                ).map((item) => {
                  const isLinked = linkedProviderIds.includes(item.firebaseId);
                  const isLinking = linkingProvider === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200/80 dark:border-gray-700/70"
                    >
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                        {item.label}
                      </span>
                      {isLinked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <Check className="w-3 h-3" />
                          Connected
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={linkingProvider !== null}
                          onClick={() => {
                            setLinkingProvider(item.id);
                            setStatusNote(null);
                            void linkProvider(item.id)
                              .then(() => {
                                setStatusNote({
                                  type: 'success',
                                  text: `${item.label} linked to your account.`,
                                });
                              })
                              .catch(() => {
                                // AuthContext surfaces the friendly authError banner
                              })
                              .finally(() => {
                                setLinkingProvider(null);
                              });
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white hover:bg-gray-100 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 border border-gray-300 dark:border-gray-600 transition-colors disabled:opacity-50"
                        >
                          {isLinking && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>{isLinking ? 'Linking...' : `Link ${item.label}`}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Cloud Sync Status & Actions */}
            <div className="pt-4 border-t border-gray-200 dark:border-gray-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {syncState === 'offline' ? (
                    <CloudOff className="w-4 h-4 text-gray-400" />
                  ) : (
                    <Cloud className="w-4 h-4 text-emerald-500" />
                  )}
                  <span>Cloud Sync</span>
                </div>
                <span className="text-xs text-gray-500 dark:text-gray-400">{syncLabel}</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Your profile, preferences, tasks, focus sessions, and streaks are private to your
                account and synced across devices automatically.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleSyncNow()}
                  disabled={syncState === 'syncing'}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 transition-colors disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handlePushPrefs()}
                  disabled={syncState === 'syncing'}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 transition-colors disabled:opacity-50"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Push Device Settings</span>
                </button>
              </div>
            </div>

            {/* Sign Out & Privacy / Delete Cloud Data */}
            <div className="pt-4 border-t border-gray-200 dark:border-gray-800 space-y-3">
              <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={clearLocalOnSignOut}
                  onChange={(e) => setClearLocalOnSignOut(e.target.checked)}
                  className="rounded border-gray-300 dark:border-gray-600 text-amber-500 focus:ring-amber-500"
                />
                <span>Also clear local tasks &amp; session history from this device on sign-out</span>
              </label>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-gray-900 hover:bg-gray-800 dark:bg-gray-100 dark:hover:bg-white text-white dark:text-gray-900 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>

                {!confirmDeleteStep ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteStep(true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Cloud Data</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteStep(false)}
                      disabled={deleting}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCloudData()}
                      disabled={deleting}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50"
                    >
                      {deleting && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>Confirm Delete</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

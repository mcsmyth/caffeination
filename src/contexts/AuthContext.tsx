import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { clearLocalUserData } from '../db/store';
import { auth, isFirebaseConfigured } from '../firebase/config';
import {
  deleteAllCloudData,
  pushLocalPreferencesToCloud,
  reconcileOnSignIn,
  startRealtimeSync,
  SyncStatus,
  updateUserProfileFields,
  UserProfileDoc,
} from '../sync/cloudSync';

const POPUP_FALLBACK_ERROR_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/unauthorized-domain',
]);

const getStandaloneSignInUrl = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    if (url.hostname === '127.0.0.1') {
      url.hostname = 'localhost';
    }
    return url.toString();
  } catch {
    return '';
  }
};

const isInEmbeddedIframe = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export interface AuthContextValue {
  user: User | null;
  profile: UserProfileDoc | null;
  authLoading: boolean;
  isConfigured: boolean;
  syncState: SyncStatus;
  lastSyncedAt: number | null;
  authError: string | null;
  authFallbackUrl: string | null;
  isEmbeddedPreview: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: (clearLocalData?: boolean) => Promise<void>;
  updateProfile: (updates: {
    displayName?: string;
    tagline?: string;
    timezone?: string;
  }) => Promise<void>;
  syncNow: () => Promise<void>;
  pushLocalPreferences: () => Promise<void>;
  deleteCloudAccountData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [syncState, setSyncState] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authFallbackUrl, setAuthFallbackUrl] = useState<string | null>(() =>
    isInEmbeddedIframe() ? getStandaloneSignInUrl() : null
  );

  const isEmbeddedPreview = isInEmbeddedIframe();
  const stopSyncRef = useRef<(() => void) | null>(null);

  const stopRealtime = useCallback(() => {
    if (stopSyncRef.current) {
      stopSyncRef.current();
      stopSyncRef.current = null;
    }
  }, []);

  // Normalize 127.0.0.1 -> localhost on load so Firebase Auth authorized domain matches
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const current = new URL(window.location.href);
      if (current.hostname === '127.0.0.1') {
        current.hostname = 'localhost';
        window.location.replace(current.toString());
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      stopRealtime();

      if (cancelled) return;
      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setSyncState('idle');
        setLastSyncedAt(null);
        setAuthLoading(false);
        return;
      }

      setAuthLoading(false);
      setSyncState('syncing');
      setAuthError(null);

      try {
        const reconciledProfile = await reconcileOnSignIn(nextUser);
        if (cancelled) return;
        setProfile(reconciledProfile);
        setSyncState('synced');
        setLastSyncedAt(Date.now());

        stopSyncRef.current = startRealtimeSync(nextUser.uid, reconciledProfile, {
          onProfileUpdate: (updated) => {
            if (!cancelled) setProfile(updated);
          },
          onSyncStatusChange: (status, errMsg) => {
            if (!cancelled) {
              setSyncState(status);
              if (status === 'error' && errMsg) {
                setAuthError(errMsg);
              }
            }
          },
          onSyncedTimestamp: (ts) => {
            if (!cancelled) setLastSyncedAt(ts);
          },
        });
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Failed to sync with cloud.';
        setSyncState(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error'
        );
        setAuthError(msg);
      }
    });

    return () => {
      cancelled = true;
      stopRealtime();
      unsubAuth();
    };
  }, [stopRealtime]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Cloud sync is not configured in this build.');
      return;
    }

    // Normalize 127.0.0.1 -> localhost before popup
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return;
    }

    setAuthError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      await signInWithPopup(auth, provider);
      setAuthFallbackUrl(isInEmbeddedIframe() ? standaloneUrl.toString() : null);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (POPUP_FALLBACK_ERROR_CODES.has(code)) {
        setAuthFallbackUrl(standaloneUrl.toString());
        if (code === 'auth/unauthorized-domain') {
          setAuthError(
            'This domain is still propagating or not authorized for Google Sign-In. Open in a standalone browser tab or wait ~60s and retry.'
          );
        } else if (code === 'auth/popup-blocked') {
          setAuthError('Sign-in popup was blocked by your browser. Allow popups or open in a standalone tab.');
        } else {
          setAuthError('Google Sign-In popup was closed before completing.');
        }
      } else {
        setAuthError(err instanceof Error ? err.message : 'Could not sign in with Google.');
      }
    }
  }, []);

  const signOutUser = useCallback(
    async (clearLocalData = false) => {
      stopRealtime();
      if (auth) {
        await signOut(auth);
      }
      setUser(null);
      setProfile(null);
      setSyncState('idle');
      setLastSyncedAt(null);
      setAuthError(null);

      if (clearLocalData) {
        await clearLocalUserData();
      }
    },
    [stopRealtime]
  );

  const updateProfile = useCallback(
    async (updates: { displayName?: string; tagline?: string; timezone?: string }) => {
      if (!user || !profile) return;
      setSyncState('syncing');
      try {
        const next = await updateUserProfileFields(user.uid, profile, updates);
        setProfile(next);
        setSyncState('synced');
        setLastSyncedAt(Date.now());
      } catch (err) {
        setSyncState('error');
        setAuthError(err instanceof Error ? err.message : 'Failed to update profile.');
        throw err;
      }
    },
    [user, profile]
  );

  const syncNow = useCallback(async () => {
    if (!user) return;
    setSyncState('syncing');
    setAuthError(null);
    try {
      const reconciled = await reconcileOnSignIn(user);
      setProfile(reconciled);
      setSyncState('synced');
      setLastSyncedAt(Date.now());
    } catch (err) {
      setSyncState('error');
      setAuthError(err instanceof Error ? err.message : 'Failed to sync now.');
    }
  }, [user]);

  const pushLocalPreferences = useCallback(async () => {
    if (!user || !profile) return;
    setSyncState('syncing');
    setAuthError(null);
    try {
      const next = await pushLocalPreferencesToCloud(user.uid, profile);
      setProfile(next);
      setSyncState('synced');
      setLastSyncedAt(Date.now());
    } catch (err) {
      setSyncState('error');
      setAuthError(err instanceof Error ? err.message : 'Failed to push settings.');
    }
  }, [user, profile]);

  const deleteCloudAccountData = useCallback(async () => {
    if (!user) return;
    stopRealtime();
    setSyncState('syncing');
    try {
      await deleteAllCloudData(user.uid);
      if (auth) {
        await signOut(auth);
      }
      setUser(null);
      setProfile(null);
      setSyncState('idle');
      setLastSyncedAt(null);
    } catch (err) {
      setSyncState('error');
      setAuthError(err instanceof Error ? err.message : 'Failed to delete cloud data.');
      throw err;
    }
  }, [user, stopRealtime]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authLoading,
        isConfigured: isFirebaseConfigured,
        syncState,
        lastSyncedAt,
        authError,
        authFallbackUrl,
        isEmbeddedPreview,
        clearAuthError,
        signInWithGoogle,
        signOutUser,
        updateProfile,
        syncNow,
        pushLocalPreferences,
        deleteCloudAccountData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};

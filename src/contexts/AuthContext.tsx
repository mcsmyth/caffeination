import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  GithubAuthProvider,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { clearLocalUserData } from '../db/store';
import { auth, isFirebaseConfigured } from '../firebase/config';
import {
  getStoredGitHubToken,
  GITHUB_TOKEN_CHANGED_EVENT,
  setStoredGitHubToken,
} from '../utils/githubTasksUtils';
import {
  deleteAllCloudData,
  pushLocalPreferencesToCloud,
  reconcileOnSignIn,
  startRealtimeSync,
  SyncStatus,
  updateUserProfileFields,
  UserProfileDoc,
} from '../sync/cloudSync';

export type AuthProviderId = 'google' | 'github';

const PROVIDER_LABELS: Record<AuthProviderId, string> = {
  google: 'Google',
  github: 'GitHub',
};

const createAuthProvider = (providerId: AuthProviderId) => {
  if (providerId === 'github') {
    const provider = new GithubAuthProvider();
    provider.addScope('read:user');
    provider.addScope('user:email');
    return provider;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
};

const createGitHubTasksProvider = () => {
  const provider = new GithubAuthProvider();
  provider.addScope('read:user');
  provider.addScope('user:email');
  provider.addScope('repo');
  return provider;
};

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
  linkedProviderIds: string[];
  githubAccessToken: string | null;
  clearAuthError: () => void;
  signInWithProvider: (providerId: AuthProviderId) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithGitHub: () => Promise<void>;
  linkProvider: (providerId: AuthProviderId) => Promise<void>;
  connectGitHubForTasks: () => Promise<string | null>;
  disconnectGitHubTasks: () => void;
  signOutUser: (clearLocalData?: boolean) => Promise<void>;
  updateProfile: (updates: {
    displayName?: string;
    tagline?: string;
    timezone?: string;
  }) => Promise<void>;
  syncNow: () => Promise<boolean>;
  pushLocalPreferences: () => Promise<boolean>;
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
  const [linkedProviderIds, setLinkedProviderIds] = useState<string[]>([]);
  const [githubAccessToken, setGithubAccessToken] = useState<string | null>(() =>
    getStoredGitHubToken()
  );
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
      setLinkedProviderIds(
        nextUser?.providerData?.map((p) => p.providerId).filter(Boolean) ?? []
      );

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

  // Keep githubAccessToken synced if updated elsewhere in the window
  useEffect(() => {
    const handleTokenChange = () => {
      setGithubAccessToken(getStoredGitHubToken());
    };
    window.addEventListener(GITHUB_TOKEN_CHANGED_EVENT, handleTokenChange);
    return () => {
      window.removeEventListener(GITHUB_TOKEN_CHANGED_EVENT, handleTokenChange);
    };
  }, []);

  const signInWithProvider = useCallback(async (providerId: AuthProviderId) => {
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

    const label = PROVIDER_LABELS[providerId];
    setAuthError(null);
    const provider = createAuthProvider(providerId);

    try {
      const result = await signInWithPopup(auth, provider);
      if (providerId === 'github') {
        const credential = GithubAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          setStoredGitHubToken(credential.accessToken);
          setGithubAccessToken(credential.accessToken);
        }
      }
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
            `This domain is still propagating or not authorized for ${label} Sign-In. Open in a standalone browser tab or wait ~60s and retry.`
          );
        } else if (code === 'auth/popup-blocked') {
          setAuthError(
            `Sign-in popup was blocked by your browser. Allow popups or open in a standalone tab.`
          );
        } else {
          setAuthError(`${label} Sign-In popup was closed before completing.`);
        }
      } else if (code === 'auth/account-exists-with-different-credential') {
        const otherProvider = providerId === 'github' ? 'Google' : 'GitHub';
        setAuthError(
          `An account with this email already exists using ${otherProvider}. Sign in with ${otherProvider} first, then link ${label} in your Profile settings.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          `${label} Sign-In is not enabled yet for this project. Try another provider or enable ${label} in Firebase Authentication.`
        );
      } else {
        setAuthError(err instanceof Error ? err.message : `Could not sign in with ${label}.`);
      }
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await signInWithProvider('google');
  }, [signInWithProvider]);

  const signInWithGitHub = useCallback(async () => {
    await signInWithProvider('github');
  }, [signInWithProvider]);

  const linkProvider = useCallback(async (providerId: AuthProviderId) => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setAuthError('Sign in first before linking another provider.');
      return;
    }

    const label = PROVIDER_LABELS[providerId];
    setAuthError(null);
    const provider = createAuthProvider(providerId);

    try {
      const result = await linkWithPopup(auth.currentUser, provider);
      setLinkedProviderIds(
        result.user.providerData?.map((p) => p.providerId).filter(Boolean) ?? []
      );
      if (providerId === 'github') {
        const credential = GithubAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          setStoredGitHubToken(credential.accessToken);
          setGithubAccessToken(credential.accessToken);
        }
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/credential-already-in-use') {
        setAuthError(`That ${label} account is already linked to a different Caffeination profile.`);
      } else if (code === 'auth/provider-already-linked') {
        setLinkedProviderIds(
          auth.currentUser?.providerData?.map((p) => p.providerId).filter(Boolean) ?? []
        );
        setAuthError(`${label} is already linked to your account.`);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked by your browser. Allow popups and try again.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(`${label} linking popup was closed before completing.`);
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(`${label} Sign-In is not enabled yet in Firebase Authentication.`);
      } else {
        setAuthError(err instanceof Error ? err.message : `Could not link ${label}.`);
      }
      throw err;
    }
  }, []);

  const connectGitHubForTasks = useCallback(async (): Promise<string | null> => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('GitHub integration is not configured in this build.');
    }

    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return null;
    }

    const provider = createGitHubTasksProvider();
    const currentUser = auth.currentUser;
    const hasGitHubLinked = Boolean(
      currentUser?.providerData?.some((p) => p.providerId === 'github.com')
    );

    try {
      const result = !currentUser
        ? await signInWithPopup(auth, provider)
        : hasGitHubLinked
          ? await reauthenticateWithPopup(currentUser, provider)
          : await linkWithPopup(currentUser, provider);

      setLinkedProviderIds(
        result.user.providerData?.map((p) => p.providerId).filter(Boolean) ?? []
      );
      const credential = GithubAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken ?? null;
      if (!token) {
        throw new Error('GitHub did not return an access token. Please try connecting again.');
      }
      setStoredGitHubToken(token);
      setGithubAccessToken(token);
      return token;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        throw new Error('Popup was blocked by your browser. Allow popups and try again.');
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('GitHub authorization popup was closed before completing.');
      }
      if (code === 'auth/credential-already-in-use') {
        throw new Error(
          'That GitHub account is already linked to another Caffeination profile. Sign in with GitHub directly to use it.'
        );
      }
      if (code === 'auth/operation-not-allowed') {
        throw new Error('GitHub Sign-In is not enabled in Firebase Authentication yet.');
      }
      if (code === 'auth/unauthorized-domain') {
        throw new Error(
          'This domain is not authorized for GitHub OAuth yet. Open in a standalone tab or retry shortly.'
        );
      }
      if (err instanceof Error) {
        throw err;
      }
      throw new Error('Could not connect to GitHub. Please try again.');
    }
  }, []);

  const disconnectGitHubTasks = useCallback(() => {
    setStoredGitHubToken(null);
    setGithubAccessToken(null);
  }, []);

  const signOutUser = useCallback(
    async (clearLocalData = false) => {
      stopRealtime();
      if (auth) {
        await signOut(auth);
      }
      setStoredGitHubToken(null);
      setGithubAccessToken(null);
      setUser(null);
      setProfile(null);
      setLinkedProviderIds([]);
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

  const syncNow = useCallback(async (): Promise<boolean> => {
    if (!user) return false;
    setSyncState('syncing');
    setAuthError(null);
    try {
      const reconciled = await reconcileOnSignIn(user);
      setProfile(reconciled);
      setSyncState('synced');
      setLastSyncedAt(Date.now());
      return true;
    } catch (err) {
      setSyncState('error');
      setAuthError(err instanceof Error ? err.message : 'Failed to sync now.');
      return false;
    }
  }, [user]);

  const pushLocalPreferences = useCallback(async (): Promise<boolean> => {
    if (!user || !profile) return false;
    setSyncState('syncing');
    setAuthError(null);
    try {
      const next = await pushLocalPreferencesToCloud(user.uid, profile);
      setProfile(next);
      setSyncState('synced');
      setLastSyncedAt(Date.now());
      return true;
    } catch (err) {
      setSyncState('error');
      setAuthError(err instanceof Error ? err.message : 'Failed to push settings.');
      return false;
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
      setStoredGitHubToken(null);
      setGithubAccessToken(null);
      setUser(null);
      setProfile(null);
      setLinkedProviderIds([]);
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
        linkedProviderIds,
        githubAccessToken,
        clearAuthError,
        signInWithProvider,
        signInWithGoogle,
        signInWithGitHub,
        linkProvider,
        connectGitHubForTasks,
        disconnectGitHubTasks,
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

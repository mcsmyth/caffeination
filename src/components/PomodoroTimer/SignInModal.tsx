import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckSquare,
  Cloud,
  Coffee,
  ExternalLink,
  Flame,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface SignInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenWaitlist?: () => void;
}

const GoogleMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

const GitHubMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
    />
  </svg>
);

export const SignInModal: React.FC<SignInModalProps> = ({
  isOpen,
  onClose,
  onOpenWaitlist,
}) => {
  const {
    user,
    authError,
    authFallbackUrl,
    isEmbeddedPreview,
    clearAuthError,
    signInWithProvider,
  } = useAuth();
  const [signingInProvider, setSigningInProvider] = useState<'google' | 'github' | null>(null);

  // Auto-close as soon as the user finishes signing in
  useEffect(() => {
    if (isOpen && user) {
      setSigningInProvider(null);
      onClose();
    }
  }, [isOpen, user, onClose]);

  useEffect(() => {
    if (isOpen) {
      clearAuthError();
      setSigningInProvider(null);
    }
  }, [isOpen, clearAuthError]);

  if (!isOpen) return null;

  const handleProviderSignIn = async (providerId: 'google' | 'github') => {
    setSigningInProvider(providerId);
    try {
      await signInWithProvider(providerId);
    } finally {
      setSigningInProvider(null);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200/80 dark:border-gray-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in to Caffeination"
        >
          {/* Warm Espresso-Amber Header */}
          <div className="relative bg-gradient-to-br from-amber-600 via-amber-500 to-orange-600 px-6 pt-6 pb-5 text-white">
            <button
              type="button"
              onClick={onClose}
              className="absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-white/85 hover:text-white hover:bg-white/15 transition-colors"
              aria-label="Close sign in dialog"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-3 shadow-inner">
              <Coffee className="w-6 h-6 text-white" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Sign in to Caffeination</h2>
            <p className="text-white/90 text-sm mt-1">
              Unlock custom timers, tasks, analytics, and private cross-device sync.
            </p>
          </div>

          {/* Body */}
          <div className="p-6 space-y-5">
            {/* Value Props */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex-shrink-0">
                  <CheckSquare className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Todo List &amp; Custom Timer Durations
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Organize tasks with time estimates, pin active work, and set custom sessions.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex-shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Focus Analytics &amp; 90-Day Heatmap
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Track deep work trends, session logs, and task estimate accuracy.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="p-2 rounded-lg bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 flex-shrink-0">
                  <Flame className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Daily Focus Goals &amp; Streaks
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Set daily minute targets and keep your focus streak alive.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex-shrink-0">
                  <Cloud className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Private Profile &amp; Cross-Device Sync
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Your tasks, scenes, music, and preferences automatically carry over.
                  </p>
                </div>
              </div>
            </div>

            {/* Inline Error / Embedded Preview Notice */}
            {(authError || (isEmbeddedPreview && authFallbackUrl)) && (
              <div
                className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 p-3.5 text-xs space-y-2"
                role="alert"
              >
                <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {authError ||
                      'Embedded preview windows can block sign-in popups. Open Caffeination in a standalone browser tab to sign in.'}
                  </p>
                </div>
                {authFallbackUrl && (
                  <a
                    href={authFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Browser to Sign In</span>
                  </a>
                )}
              </div>
            )}

            {/* OAuth Provider Buttons */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleProviderSignIn('google')}
                disabled={signingInProvider !== null}
                className="w-full min-h-[44px] flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white hover:bg-gray-50 dark:bg-gray-800 dark:hover:bg-gray-750 text-gray-800 dark:text-gray-100 font-semibold text-sm border border-gray-300 dark:border-gray-700 shadow-sm hover:shadow transition-all focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
              >
                {signingInProvider === 'google' ? (
                  <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                ) : (
                  <GoogleMark className="w-5 h-5 flex-shrink-0" />
                )}
                <span>
                  {signingInProvider === 'google'
                    ? 'Opening Google Sign-In...'
                    : 'Continue with Google'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleProviderSignIn('github')}
                disabled={signingInProvider !== null}
                className="w-full min-h-[44px] flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-[#24292F] hover:bg-[#1b1f23] dark:bg-gray-100 dark:hover:bg-white text-white dark:text-gray-900 font-semibold text-sm border border-[#24292F] dark:border-gray-200 shadow-sm hover:shadow transition-all focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
              >
                {signingInProvider === 'github' ? (
                  <Loader2 className="w-5 h-5 animate-spin text-amber-400 dark:text-amber-600" />
                ) : (
                  <GitHubMark className="w-5 h-5 flex-shrink-0" />
                )}
                <span>
                  {signingInProvider === 'github'
                    ? 'Opening GitHub Sign-In...'
                    : 'Continue with GitHub'}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] py-2 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
              >
                Continue in Free Mode
              </button>
            </div>

            {/* Privacy & iOS Waitlist Footer */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2 text-center">
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400 dark:text-gray-500">
                <Lock className="w-3 h-3" />
                <span>Private by default — your profile &amp; stats are visible only to you.</span>
              </div>
              {onOpenWaitlist && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWaitlist();
                  }}
                  className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Coming soon to iOS ($1.99) — Join the waitlist →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

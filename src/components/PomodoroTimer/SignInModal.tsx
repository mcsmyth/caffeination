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
    signInWithGoogle,
  } = useAuth();
  const [signingIn, setSigningIn] = useState(false);

  // Auto-close as soon as the user finishes signing in
  useEffect(() => {
    if (isOpen && user) {
      setSigningIn(false);
      onClose();
    }
  }, [isOpen, user, onClose]);

  useEffect(() => {
    if (isOpen) {
      clearAuthError();
      setSigningIn(false);
    }
  }, [isOpen, clearAuthError]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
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
              className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors"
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
                      'Embedded preview windows can block Google sign-in popups. Open Caffeination in a standalone browser tab to sign in.'}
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

            {/* Primary Google OAuth Button */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={signingIn}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white hover:bg-gray-50 dark:bg-gray-800 dark:hover:bg-gray-750 text-gray-800 dark:text-gray-100 font-semibold text-sm border border-gray-300 dark:border-gray-700 shadow-sm hover:shadow transition-all focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                ) : (
                  <GoogleMark className="w-5 h-5 flex-shrink-0" />
                )}
                <span>{signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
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

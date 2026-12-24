import React from 'react';
import { X } from 'lucide-react';

export const WELCOME_TIPS_STORAGE_KEY = 'caffeination_welcome_seen_v1';
export const WELCOME_TIPS_COOKIE_NAME = 'caffeination_welcomed';

interface TipItem {
  emoji: string;
  title: string;
  description: string;
}

const WELCOME_TIPS: TipItem[] = [
  {
    emoji: '⏱️',
    title: 'Pick a Focus Block',
    description: 'Choose 25m, 45m, 120m, or a break and press Start (or Space) to begin.',
  },
  {
    emoji: '☕',
    title: 'Brew & Earn Stamps',
    description: 'Pick a café drink in the header and collect loyalty stamps as you finish sessions.',
  },
  {
    emoji: '🎧',
    title: 'Lofi & Ambience',
    description: 'Blend lofi beats with rain, café chatter, vinyl, or fireplace in Settings.',
  },
  {
    emoji: '🖼️',
    title: 'Floating Mini-Timer',
    description: 'Pop out a compact PiP timer window so your countdown stays visible in other tabs.',
  },
  {
    emoji: '⌨️',
    title: 'Spotlight Search',
    description: 'Press ⌘K (or Ctrl+K) anytime to switch scenes, timers, or audio in seconds.',
  },
  {
    emoji: '☁️',
    title: 'Free Cloud Sync',
    description: 'Sign in with Google or GitHub for tasks, custom timers, streaks, and analytics.',
  },
];

const INTERNAL_BOOT_STORAGE_KEYS = new Set([
  'pomodoro_indexeddb_migrated_v1',
  'pomodoro_first_visit_date_v1',
  'pomodoro_anon_visitor_id',
  'pomodoro_soft_launch_metrics_v1',
]);

const isInternalBootKey = (key: string): boolean =>
  INTERNAL_BOOT_STORAGE_KEYS.has(key) || key.startsWith('firebase:');

/**
 * Returns true only for brand-new visitors who have no cookies and no cached user data in localStorage.
 * Ignores internal boot & passive telemetry keys written automatically on page load.
 */
export const shouldShowWelcomeTips = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (typeof document !== 'undefined' && document.cookie.trim().length > 0) {
      return false;
    }
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && !isInternalBootKey(key)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Marks the welcome tips modal as seen in both localStorage and a first-party cookie.
 */
export const markWelcomeTipsSeen = (): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WELCOME_TIPS_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota / private-mode errors
  }
  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${WELCOME_TIPS_COOKIE_NAME}=1; max-age=31536000; path=/; SameSite=Lax`;
    }
  } catch {
    // Ignore cookie errors
  }
};

interface WelcomeTipsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSignIn?: () => void;
  isSignedIn?: boolean;
}

export const WelcomeTipsModal: React.FC<WelcomeTipsModalProps> = ({
  isOpen,
  onClose,
  onOpenSignIn,
  isSignedIn = false,
}) => {
  if (!isOpen) return null;

  const handleDismiss = () => {
    markWelcomeTipsSeen();
    onClose();
  };

  const handleSignIn = () => {
    markWelcomeTipsSeen();
    onClose();
    onOpenSignIn?.();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={handleDismiss}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200/80 dark:border-gray-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to Caffeination — Quick Tips"
        >
          {/* Warm Espresso-Amber Header */}
          <div className="relative flex-shrink-0 bg-gradient-to-br from-amber-600 via-amber-500 to-orange-600 px-6 pt-5 pb-4 text-white">
            <button
              type="button"
              onClick={handleDismiss}
              className="absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-white/85 hover:text-white hover:bg-white/15 transition-colors"
              aria-label="Close welcome tips"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 pr-10">
              <span className="text-2xl leading-none" aria-hidden="true">
                ☕
              </span>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                Welcome to Caffeination
              </h2>
            </div>
            <p className="text-white/90 text-xs sm:text-sm mt-1">
              Your cozy focus café — quick tips to get the most out of your session.
            </p>
          </div>

          {/* Scrollable Tips Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {WELCOME_TIPS.map((tip) => (
                <div
                  key={tip.title}
                  className="flex items-start gap-2.5 rounded-xl p-3 bg-amber-50/50 dark:bg-gray-800/60 border border-amber-100/80 dark:border-gray-800"
                >
                  <span
                    className="text-lg leading-none flex-shrink-0 mt-0.5 select-none"
                    aria-hidden="true"
                  >
                    {tip.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 leading-snug">
                      {tip.title}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 leading-snug">
                      {tip.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Footer CTAs */}
          <div className="flex-shrink-0 px-6 pt-2 pb-5 border-t border-gray-100 dark:border-gray-800 space-y-1.5 bg-white dark:bg-gray-900">
            <button
              type="button"
              onClick={handleDismiss}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <span aria-hidden="true">🚀</span>
              <span>Start Focusing</span>
            </button>

            {!isSignedIn && onOpenSignIn && (
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full min-h-[40px] py-1.5 text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300 transition-colors"
              >
                Sign in with Google or GitHub →
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

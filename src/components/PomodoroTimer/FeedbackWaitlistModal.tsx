import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Loader2,
  MessageSquareHeart,
  Send,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { submitSoftLaunchFeedback } from '../../utils/metricsUtils';

export type FeedbackModalTab = 'feedback' | 'waitlist';

interface FeedbackWaitlistModalProps {
  isOpen: boolean;
  initialTab?: FeedbackModalTab;
  defaultEmail?: string | null;
  onClose: () => void;
}

const PULSE_OPTIONS = [
  { value: 1, label: 'Rough' },
  { value: 2, label: 'Okay' },
  { value: 3, label: 'Good' },
  { value: 4, label: 'Great' },
  { value: 5, label: 'Love it' },
];

export const FeedbackWaitlistModal: React.FC<FeedbackWaitlistModalProps> = ({
  isOpen,
  initialTab = 'feedback',
  defaultEmail = '',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<FeedbackModalTab>(initialTab);
  const [feedbackType, setFeedbackType] = useState<'feedback' | 'bug'>('feedback');
  const [rating, setRating] = useState<number | undefined>(undefined);
  const [message, setMessage] = useState<string>('');
  const [email, setEmail] = useState<string>(defaultEmail || '');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTab, setSubmittedTab] = useState<FeedbackModalTab | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setEmail((prev) => prev || defaultEmail || '');
      setError(null);
      setSubmittedTab(null);
    }
  }, [isOpen, initialTab, defaultEmail]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await submitSoftLaunchFeedback(
        activeTab === 'waitlist'
          ? { kind: 'ios_waitlist', email, message }
          : { kind: feedbackType, rating, message, email: email || undefined }
      );
      if (!result.ok) {
        setError(result.error || 'Could not submit right now.');
        return;
      }
      setSubmittedTab(activeTab);
      setMessage('');
      setRating(undefined);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-md rounded-2xl bg-[#f2f2f7] dark:bg-[#1c1c1e] shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Feedback and iOS App Waitlist"
        >
          {/* Header + HIG Segmented Control */}
          <div className="px-5 pt-5 pb-4 bg-white/80 dark:bg-[#2c2c2e]/70 border-b border-black/5 dark:border-white/10 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[19px] font-bold tracking-tight text-gray-900 dark:text-white">
                {activeTab === 'waitlist' ? 'iOS App Waitlist' : 'Share Feedback'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="flex items-center justify-center w-9 h-9 -mr-1.5 rounded-full text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/[0.06] dark:bg-white/[0.1]"
              role="tablist"
              aria-label="Feedback or iOS waitlist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'feedback'}
                onClick={() => {
                  setActiveTab('feedback');
                  setError(null);
                  setSubmittedTab(null);
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'feedback'
                    ? 'bg-white dark:bg-[#3a3a3c] text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <MessageSquareHeart className="w-3.5 h-3.5 text-amber-500" />
                Feedback
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'waitlist'}
                onClick={() => {
                  setActiveTab('waitlist');
                  setError(null);
                  setSubmittedTab(null);
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'waitlist'
                    ? 'bg-white dark:bg-[#3a3a3c] text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 text-blue-500" />
                iOS Waitlist
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-5">
            {submittedTab ? (
              <div className="py-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  {submittedTab === 'waitlist'
                    ? "You're on the iOS Waitlist!"
                    : 'Thanks for the note!'}
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 max-w-xs mx-auto leading-relaxed">
                  {submittedTab === 'waitlist'
                    ? "We'll send one quiet note when Caffeination for iOS launches on the App Store."
                    : 'Every piece of soft-launch feedback directly shapes what we build next.'}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-2 min-h-[42px] px-6 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold transition-colors"
                >
                  Back to Café
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {activeTab === 'waitlist' ? (
                  <>
                    <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-transparent border border-amber-500/25 p-3.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <Sparkles className="w-3.5 h-3.5" />
                        Caffeination for iOS — Coming Soon
                      </div>
                      <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                        Native SwiftUI focus café with Lock Screen Live Activities, Dynamic Island
                        brewing timer, StandBy mode, and iCloud sync. Planned at a single{' '}
                        <span className="font-semibold text-gray-900 dark:text-white">$1.99</span>{' '}
                        App Store unlock.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="waitlist-email"
                        className="block text-xs font-semibold text-gray-600 dark:text-gray-300 px-1"
                      >
                        Email address
                      </label>
                      <input
                        id="waitlist-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#2c2c2e] border border-black/10 dark:border-white/10 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="waitlist-note"
                        className="block text-xs font-semibold text-gray-600 dark:text-gray-300 px-1"
                      >
                        #1 feature you want on iOS (optional)
                      </label>
                      <input
                        id="waitlist-note"
                        type="text"
                        maxLength={300}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="e.g. Dynamic Island timer, Apple Watch, iCloud sync..."
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#2c2c2e] border border-black/10 dark:border-white/10 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    {/* Quick 1-5 Pulse */}
                    <div className="space-y-1.5">
                      <span className="block text-xs font-semibold text-gray-600 dark:text-gray-300 px-1">
                        How is Caffeination feeling so far?
                      </span>
                      <div className="grid grid-cols-5 gap-1.5">
                        {PULSE_OPTIONS.map((opt) => {
                          const selected = rating === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setRating(selected ? undefined : opt.value)}
                              className={`min-h-[42px] px-1 rounded-xl text-[11px] font-semibold transition-all border ${
                                selected
                                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                                  : 'bg-white dark:bg-[#2c2c2e] text-gray-700 dark:text-gray-200 border-black/5 dark:border-white/10 hover:border-amber-400/60'
                              }`}
                              aria-pressed={selected}
                            >
                              <div className="text-xs font-bold">{opt.value}</div>
                              <div className="text-[10px] opacity-85">{opt.label}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Idea vs Bug chip */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFeedbackType('feedback')}
                        className={`flex-1 min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                          feedbackType === 'feedback'
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                            : 'bg-white dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300 border-black/5 dark:border-white/10'
                        }`}
                      >
                        <MessageSquareHeart className="w-3.5 h-3.5" />
                        Idea / Feedback
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedbackType('bug')}
                        className={`flex-1 min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                          feedbackType === 'bug'
                            ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40'
                            : 'bg-white dark:bg-[#2c2c2e] text-gray-600 dark:text-gray-300 border-black/5 dark:border-white/10'
                        }`}
                      >
                        <Bug className="w-3.5 h-3.5" />
                        Report Bug
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="feedback-message"
                        className="block text-xs font-semibold text-gray-600 dark:text-gray-300 px-1"
                      >
                        Your note
                      </label>
                      <textarea
                        id="feedback-message"
                        rows={3}
                        maxLength={1000}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder={
                          feedbackType === 'bug'
                            ? 'What happened and which browser were you using?'
                            : 'What feels great, or what would make this your daily focus space?'
                        }
                        className="w-full p-3 rounded-xl bg-white dark:bg-[#2c2c2e] border border-black/10 dark:border-white/10 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="feedback-email"
                        className="block text-xs font-semibold text-gray-600 dark:text-gray-300 px-1"
                      >
                        Email for reply (optional)
                      </label>
                      <input
                        id="feedback-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="w-full min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#2c2c2e] border border-black/10 dark:border-white/10 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </>
                )}

                {error && (
                  <div
                    className="flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/70 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? 'Sending...'
                      : activeTab === 'waitlist'
                        ? 'Join iOS Waitlist'
                        : 'Send Feedback'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

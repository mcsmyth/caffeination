import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, CircleDot, Coffee, Pause, Play, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { BrewDrinkId, getBrewDrinkById } from '../../config/brewDrinks';
import { SessionKind } from '../../utils/timerUtils';
import {
  getAmbientLightingEnabled,
  VISUAL_PREFS_CHANGED_EVENT,
} from '../../utils/settingsUtils';
import { toAbsoluteAssetUrl } from '../../utils/pipAndFaviconUtils';
import { AnimeDrinkIcon } from './AnimeDrinkIcon';
import { getTimeOfDayTint, resolveCoffeeShopBackgroundUrl } from './CoffeeMug';

export interface MiniTimerPiPProps {
  pipWindow: Window | null;
  timeText: string;
  endsAtText?: string;
  activeTaskText?: string | null;
  drinkId: BrewDrinkId;
  sessionKind: SessionKind;
  isRunning: boolean;
  isPaused: boolean;
  isComplete: boolean;
  progressPercent: number;
  completedFocusInCycle: number;
  sessionsPerCycle: number;
  onToggleRun: () => void;
  onReset: () => void;
  onExtendFiveMinutes: () => void;
  onCompleteActiveTask?: () => void;
  onStartNextSession?: () => void;
}

export type MiniTimerPiPContentProps = Omit<MiniTimerPiPProps, 'pipWindow'>;

export const MiniTimerPiPContent: React.FC<MiniTimerPiPContentProps> = ({
  timeText,
  endsAtText,
  activeTaskText,
  drinkId,
  sessionKind,
  isRunning,
  isPaused,
  isComplete,
  progressPercent,
  completedFocusInCycle,
  sessionsPerCycle,
  onToggleRun,
  onReset,
  onExtendFiveMinutes,
  onCompleteActiveTask,
  onStartNextSession,
}) => {
  const [bgUrl, setBgUrl] = useState<string>(() =>
    toAbsoluteAssetUrl(resolveCoffeeShopBackgroundUrl())
  );
  const [ambientLighting, setAmbientLighting] = useState<boolean>(getAmbientLightingEnabled);
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());

  useEffect(() => {
    const refreshBg = () => setBgUrl(toAbsoluteAssetUrl(resolveCoffeeShopBackgroundUrl()));
    const refreshPrefs = () => setAmbientLighting(getAmbientLightingEnabled());

    window.addEventListener('coffeeShopImageChanged', refreshBg);
    window.addEventListener(VISUAL_PREFS_CHANGED_EVENT, refreshPrefs);
    const hourInterval = setInterval(() => setCurrentHour(new Date().getHours()), 60_000 * 10);

    return () => {
      window.removeEventListener('coffeeShopImageChanged', refreshBg);
      window.removeEventListener(VISUAL_PREFS_CHANGED_EVENT, refreshPrefs);
      clearInterval(hourInterval);
    };
  }, []);

  const drink = getBrewDrinkById(drinkId);
  const clampedPct = Math.max(0, Math.min(100, Math.round(progressPercent)));
  const fillLevel = isComplete
    ? 100
    : sessionKind === 'break'
      ? Math.max(12, 100 - clampedPct)
      : Math.max(15, clampedPct);

  const cycleDots = Array.from(
    { length: Math.max(1, sessionsPerCycle) },
    (_, i) => i < completedFocusInCycle
  );

  // Reactive atmosphere wash matching session state + chosen brew drink
  const stateOverlayStyle: React.CSSProperties = isComplete
    ? {
        background:
          'radial-gradient(circle at 50% 30%, rgba(52, 211, 153, 0.34), rgba(6, 78, 59, 0.56))',
      }
    : sessionKind === 'break'
      ? {
          background:
            'radial-gradient(circle at 80% 20%, rgba(96, 165, 250, 0.3), rgba(15, 23, 42, 0.52))',
        }
      : isPaused
        ? {
            background: 'rgba(12, 10, 9, 0.58)',
          }
        : {
            background: `radial-gradient(circle at 18% 45%, ${drink.accentColor}3d, rgba(16, 12, 10, 0.44) 68%)`,
          };

  const progressBarBackground = isComplete
    ? 'linear-gradient(90deg, #10b981, #34d399, #a7f3d0)'
    : sessionKind === 'break'
      ? 'linear-gradient(90deg, #3b82f6, #60a5fa, #bfdbfe)'
      : `linear-gradient(90deg, ${drink.liquidFrom}, ${drink.accentColor}, ${drink.foamColor})`;

  const statusBadgeText = isComplete
    ? 'Brew Ready'
    : isRunning && endsAtText
      ? `Ends ${endsAtText}`
      : isPaused
        ? 'Paused'
        : 'Ready';

  const statusSubtitle = isComplete
    ? sessionKind === 'focus'
      ? `${drink.name} served`
      : 'Break finished'
    : sessionKind === 'break'
      ? 'Sipping break'
      : `${drink.name} · ${clampedPct}%`;

  return (
    <div
      className="relative w-full h-full overflow-hidden flex flex-col justify-between p-3.5 text-white select-none"
      data-testid="mini-timer-pip"
    >
      {/* Live Café Scene Backdrop */}
      {bgUrl && (
        <img
          src={bgUrl}
          alt=""
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full object-cover scale-105 transition-all duration-500 ${
            isPaused ? 'blur-[3px] brightness-75 saturate-75' : 'blur-[2px] brightness-90'
          }`}
        />
      )}

      {/* Calibrated Café Scrim + Time-of-Day & Reactive State Glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(14, 11, 9, 0.52) 0%, rgba(14, 11, 9, 0.36) 50%, rgba(14, 11, 9, 0.68) 100%)',
        }}
        aria-hidden="true"
      />
      {ambientLighting && (
        <div
          className="absolute inset-0 pointer-events-none transition-all duration-700"
          style={{ background: getTimeOfDayTint(currentHour) }}
          aria-hidden="true"
        />
      )}
      <div
        className="absolute inset-0 pointer-events-none transition-all duration-500"
        style={stateOverlayStyle}
        aria-hidden="true"
      />

      {/* Top Row: Caffeination Wordmark + Status Pill */}
      <div className="pip-header-row relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-full flex-shrink-0 shadow-sm"
            style={{
              backgroundColor: isComplete
                ? '#34d399'
                : sessionKind === 'break'
                  ? '#60a5fa'
                  : drink.accentColor,
            }}
            aria-hidden="true"
          />
          <span
            className="text-[12px] font-semibold tracking-tight text-white/95 truncate"
            style={{ textShadow: '0 1px 8px rgba(0, 0, 0, 0.6)' }}
          >
            Caffeination
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums border backdrop-blur-md flex-shrink-0 ${
            isComplete
              ? 'bg-emerald-500/25 border-emerald-300/35 text-emerald-100'
              : isPaused
                ? 'bg-white/10 border-white/15 text-white/80'
                : sessionKind === 'break'
                  ? 'bg-blue-500/20 border-blue-300/30 text-blue-100'
                  : 'bg-black/35 border-white/15 text-amber-200/95'
          }`}
        >
          {isComplete && <Sparkles className="w-3 h-3 text-emerald-300" />}
          {statusBadgeText}
        </span>
      </div>

      {/* Center Hero Row: Live-Brewing Anime Cup + Countdown + Apple HIG Controls */}
      <div className="relative z-10 flex items-center justify-between gap-3 my-auto py-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-12 h-12 rounded-2xl hig-glass flex items-center justify-center flex-shrink-0"
            title={drink.name}
          >
            <AnimeDrinkIcon
              drinkId={drink.id}
              size={40}
              fillPercent={fillLevel}
              steaming={isRunning && sessionKind === 'focus'}
              sparkles={isComplete || clampedPct >= 50}
            />
          </div>

          <div className="min-w-0">
            <div
              className="font-mono text-[34px] leading-none font-semibold tracking-tight tabular-nums text-white"
              style={{ textShadow: '0 2px 14px rgba(0, 0, 0, 0.55)' }}
            >
              {timeText}
            </div>
            <div className="pip-drink-subtitle text-[11px] font-medium text-white/75 truncate mt-1">
              {statusSubtitle}
            </div>
          </div>
        </div>

        {/* Apple HIG Frosted Controls */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isComplete && onStartNextSession ? (
            <button
              type="button"
              onClick={onStartNextSession}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-gray-950 text-xs font-semibold shadow-lg active:scale-95 transition-all"
              aria-label={sessionKind === 'focus' ? 'Start break' : 'Start focus'}
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>{sessionKind === 'focus' ? 'Break' : 'Focus'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleRun}
                className="w-10 h-10 rounded-full bg-white hover:bg-amber-50 text-gray-900 shadow-lg flex items-center justify-center active:scale-95 transition-all"
                title={isRunning ? 'Pause timer' : 'Start timer'}
                aria-label={isRunning ? 'Pause timer' : 'Start timer'}
              >
                {isRunning ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              {(isRunning || isPaused) && (
                <button
                  type="button"
                  onClick={onExtendFiveMinutes}
                  className="pip-extend-btn h-9 px-2.5 rounded-full hig-glass-interactive text-white/90 hover:text-white text-[11px] font-semibold inline-flex items-center gap-0.5"
                  title="Add 5 minutes"
                  aria-label="Add 5 minutes"
                >
                  <Plus className="w-3 h-3" />
                  <span>5m</span>
                </button>
              )}

              <button
                type="button"
                onClick={onReset}
                className="w-9 h-9 rounded-full hig-glass-interactive text-white/85 hover:text-white flex items-center justify-center"
                title="Reset timer"
                aria-label="Reset timer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Optional Active Task Frosted Pill (with 1-click Complete) */}
      {sessionKind === 'focus' && activeTaskText && (
        <div className="pip-task-row relative z-10 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hig-glass mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <CircleDot
              className={`w-3 h-3 text-amber-400 flex-shrink-0 ${
                isRunning ? 'animate-pulse' : 'opacity-60'
              }`}
            />
            <span className="text-[11px] font-medium text-white/95 truncate">
              {activeTaskText}
            </span>
          </div>
          {onCompleteActiveTask && (
            <button
              type="button"
              onClick={onCompleteActiveTask}
              className="p-1 rounded-full hover:bg-emerald-500/25 text-emerald-300 hover:text-emerald-200 transition-colors flex-shrink-0"
              title="Mark task complete"
              aria-label={`Mark "${activeTaskText}" complete`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Bottom Row: Drink-Themed Gradient Progress Bar + Whisper-Quiet Cycle Dots */}
      <div className="relative z-10 flex items-center gap-2.5">
        <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden backdrop-blur-sm">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${isComplete ? 100 : clampedPct}%`,
              background: progressBarBackground,
            }}
          />
        </div>
        <div
          className="flex items-center gap-1 flex-shrink-0"
          title={`Cycle ${completedFocusInCycle} of ${sessionsPerCycle}`}
          aria-label={`Cycle ${completedFocusInCycle} of ${sessionsPerCycle}`}
        >
          {cycleDots.map((filled, idx) => (
            <span
              key={idx}
              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                filled ? 'bg-amber-400' : 'bg-white/30'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export const MiniTimerPiP: React.FC<MiniTimerPiPProps> = ({ pipWindow, ...contentProps }) => {
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!pipWindow || pipWindow.closed) {
      setMountNode(null);
      return;
    }
    const existing = pipWindow.document.getElementById('pip-root');
    if (existing) {
      setMountNode(existing);
    } else {
      const root = pipWindow.document.createElement('div');
      root.id = 'pip-root';
      pipWindow.document.body.appendChild(root);
      setMountNode(root);
    }
  }, [pipWindow]);

  // Keep PiP window title updated with live countdown for OS window switchers
  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    pipWindow.document.title = contentProps.isComplete
      ? "Brew Ready ☕ — Caffeination"
      : `${contentProps.timeText} · Caffeination`;
  }, [pipWindow, contentProps.timeText, contentProps.isComplete]);

  if (!pipWindow || pipWindow.closed || !mountNode) {
    return null;
  }

  return createPortal(<MiniTimerPiPContent {...contentProps} />, mountNode);
};

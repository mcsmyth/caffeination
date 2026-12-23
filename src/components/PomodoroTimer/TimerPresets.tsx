import React, { useState, useRef, useEffect } from 'react';
import { Lock } from 'lucide-react';
import { DEFAULT_PRESETS_MINUTES, minutesToSeconds, secondsToMinutes, SessionKind } from '../../utils/timerUtils';

interface TimerPresetsProps {
  selectedTime: number; // in seconds
  selectedKind?: SessionKind;
  onSelectPreset: (seconds: number, kind?: SessionKind) => void;
  onSetCustomTime: (seconds: number) => void;
  customTime: number; // in seconds
  customTimeLocked?: boolean;
  onRequestSignIn?: () => void;
}

export const TimerPresets: React.FC<TimerPresetsProps> = ({ 
  selectedTime,
  selectedKind,
  onSelectPreset,
  onSetCustomTime,
  customTime,
  customTimeLocked = false,
  onRequestSignIn,
}) => {
  const [isEditingCustom, setIsEditingCustom] = useState(false);
  const [customMinutes, setCustomMinutes] = useState<number>(secondsToMinutes(customTime));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCustomMinutes(secondsToMinutes(customTime));
  }, [customTime]);

  useEffect(() => {
    if (customTimeLocked && isEditingCustom) {
      setIsEditingCustom(false);
    }
  }, [customTimeLocked, isEditingCustom]);

  useEffect(() => {
    if (isEditingCustom && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditingCustom]);

  const presets: Array<{ label: string; minutes: number; kind: SessionKind }> = [
    { label: 'Focus', minutes: DEFAULT_PRESETS_MINUTES.POMODORO, kind: 'focus' },
    { label: 'Deep Focus', minutes: DEFAULT_PRESETS_MINUTES.EXTENDED, kind: 'focus' },
    { label: 'Short Break', minutes: DEFAULT_PRESETS_MINUTES.SHORT_BREAK, kind: 'break' },
    { label: 'Long Break', minutes: DEFAULT_PRESETS_MINUTES.MEDIUM_BREAK, kind: 'break' },
  ];

  const handleCustomClick = () => {
    if (customTimeLocked) {
      onRequestSignIn?.();
      return;
    }
    if (!isEditingCustom) {
      const seconds = minutesToSeconds(customMinutes);
      if (customMinutes >= 1 && customMinutes <= 120) {
        onSelectPreset(seconds, 'focus');
      }
      setIsEditingCustom(true);
    }
  };

  const handleCustomSubmit = (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
    }

    if (customMinutes >= 1 && customMinutes <= 120) {
      const seconds = minutesToSeconds(customMinutes);
      onSetCustomTime(seconds);
      onSelectPreset(seconds, 'focus');
      setIsEditingCustom(false);
    }
  };

  const handleCustomBlur = () => {
    handleCustomSubmit();
  };

  const handleCustomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value, 10);
    if (!isNaN(value) && value >= 0) {
      setCustomMinutes(value);
    } else if (e.target.value === '') {
      setCustomMinutes(0);
    }
  };

  const handleCustomKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleCustomSubmit();
    } else if (e.key === 'Escape') {
      setIsEditingCustom(false);
      setCustomMinutes(secondsToMinutes(customTime));
    }
  };

  const matchesPreset = (preset: { minutes: number; kind: SessionKind }) =>
    selectedTime === minutesToSeconds(preset.minutes) &&
    (selectedKind === undefined || selectedKind === preset.kind);

  const isCustomSelected =
    !customTimeLocked && selectedTime === customTime && !presets.some(matchesPreset);

  return (
    <div className="flex justify-center">
      <div
        className="inline-flex flex-wrap items-center justify-center gap-1 p-1.5 rounded-2xl sm:rounded-full hig-glass"
        role="group"
        aria-label="Timer presets"
      >
        {presets.map((preset) => {
          const seconds = minutesToSeconds(preset.minutes);
          const isSelected = matchesPreset(preset);

          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSelectPreset(seconds, preset.kind)}
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all duration-200 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-amber-400/75 ${
                isSelected
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
              aria-pressed={isSelected}
              aria-label={`Set timer to ${preset.label} (${preset.minutes} minutes)`}
            >
              <span>{preset.label}</span>
              <span
                className={`ml-1.5 text-[11px] tabular-nums ${
                  isSelected ? 'text-gray-500' : 'text-white/55'
                }`}
              >
                {preset.minutes}m
              </span>
            </button>
          );
        })}

        {/* Custom Timer segment (subtly grayed out & locked when logged out) */}
        {!customTimeLocked && isEditingCustom ? (
          <form
            onSubmit={handleCustomSubmit}
            className="inline-flex items-center gap-1 min-h-[40px] px-3.5 py-1 rounded-full bg-white text-gray-900 shadow-md"
          >
            <input
              ref={inputRef}
              type="number"
              min="1"
              max="120"
              value={customMinutes || ''}
              onChange={handleCustomChange}
              onBlur={handleCustomBlur}
              onKeyDown={handleCustomKeyDown}
              className="w-11 bg-transparent text-xs sm:text-sm font-semibold text-gray-900 text-center focus:outline-none tabular-nums"
              placeholder="min"
              style={{ WebkitAppearance: 'none', MozAppearance: 'textfield' }}
              aria-label="Custom timer minutes"
            />
            <span className="text-[11px] font-medium text-gray-500">min</span>
          </form>
        ) : (
          <button
            type="button"
            onClick={handleCustomClick}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all duration-200 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-amber-400/75 ${
              customTimeLocked
                ? 'text-white/40 hover:text-white/65 hover:bg-white/5 cursor-pointer'
                : isCustomSelected
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
            }`}
            aria-pressed={isCustomSelected}
            aria-label={
              customTimeLocked
                ? 'Custom timer (sign in to unlock)'
                : `Set custom timer (${customMinutes} minutes)`
            }
            title={
              customTimeLocked
                ? 'Sign in to set custom timer durations'
                : 'Click to edit custom focus duration'
            }
          >
            {customTimeLocked && <Lock className="w-3 h-3 opacity-80" />}
            <span>Custom</span>
            {!customTimeLocked && (
              <span
                className={`text-[11px] tabular-nums ${
                  isCustomSelected ? 'text-gray-500' : 'text-white/55'
                }`}
              >
                {customMinutes}m
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
};


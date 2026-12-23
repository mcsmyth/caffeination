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

  const presets: Array<{ label: string; minutes: number; color: string; kind: SessionKind }> = [
    { label: 'Short Break', minutes: DEFAULT_PRESETS_MINUTES.SHORT_BREAK, color: 'bg-blue-500 hover:bg-blue-600', kind: 'break' },
    { label: 'Medium Break', minutes: DEFAULT_PRESETS_MINUTES.MEDIUM_BREAK, color: 'bg-indigo-500 hover:bg-indigo-600', kind: 'break' },
    { label: 'Pomodoro', minutes: DEFAULT_PRESETS_MINUTES.POMODORO, color: 'bg-red-500 hover:bg-red-600', kind: 'focus' },
    { label: 'Extended', minutes: DEFAULT_PRESETS_MINUTES.EXTENDED, color: 'bg-purple-500 hover:bg-purple-600', kind: 'focus' },
  ];

  const handleCustomClick = () => {
    if (customTimeLocked) {
      onRequestSignIn?.();
      return;
    }
    if (!isEditingCustom) {
      // First select the custom time, then enter edit mode
      const seconds = minutesToSeconds(customMinutes);
      if (customMinutes >= 1 && customMinutes <= 60) {
        onSelectPreset(seconds, 'focus');
      }
      setIsEditingCustom(true);
    }
  };

  const handleCustomSubmit = (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
    }
    
    if (customMinutes >= 1 && customMinutes <= 60) {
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

  const isCustomSelected = !customTimeLocked && selectedTime === customTime && !presets.some(matchesPreset);

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
      {presets.map((preset) => {
        const seconds = minutesToSeconds(preset.minutes);
        const isSelected = matchesPreset(preset);
        
        return (
          <button
            key={preset.label}
            onClick={() => onSelectPreset(seconds, preset.kind)}
            className={`px-4 py-3 rounded-lg text-white font-semibold transition-all duration-200 shadow-lg backdrop-blur-sm ${
              isSelected
                ? `${preset.color} ring-4 ring-offset-2 ring-offset-white/50 dark:ring-offset-black/50 ring-white/50 scale-105 opacity-100`
                : `${preset.color} opacity-90 hover:opacity-100`
            }`}
            style={
              isSelected
                ? { textShadow: '0 2px 8px rgba(0, 0, 0, 0.5)' }
                : { textShadow: '0 2px 8px rgba(0, 0, 0, 0.5)' }
            }
            aria-label={`Set timer to ${preset.minutes} minutes`}
          >
            <div className="text-sm font-medium">{preset.label}</div>
            <div className="text-lg font-bold">{preset.minutes} min</div>
          </button>
        );
      })}
      
      {/* Custom Timer Button (grayed out & locked when logged out) */}
      <div
        className={`px-4 py-3 rounded-lg font-semibold transition-all duration-200 shadow-lg backdrop-blur-sm ${
          customTimeLocked
            ? 'bg-gray-600/55 hover:bg-gray-600/70 text-white/65 border border-white/15 grayscale opacity-75'
            : isCustomSelected
              ? 'bg-teal-500 text-white ring-4 ring-offset-2 ring-offset-white/50 dark:ring-offset-black/50 ring-white/50 scale-105 opacity-100'
              : 'bg-teal-500 hover:bg-teal-600 text-white opacity-90 hover:opacity-100'
        }`}
        style={{ textShadow: '0 2px 8px rgba(0, 0, 0, 0.5)' }}
      >
        {!customTimeLocked && isEditingCustom ? (
          <form onSubmit={handleCustomSubmit} className="h-full flex flex-col justify-center items-center">
            <div className="text-sm font-medium mb-1">Custom</div>
            <input
              ref={inputRef}
              type="number"
              min="1"
              max="60"
              value={customMinutes || ''}
              onChange={handleCustomChange}
              onBlur={handleCustomBlur}
              onKeyDown={handleCustomKeyDown}
              className="w-full bg-white/20 backdrop-blur-sm border border-white/30 rounded px-2 py-1 text-lg font-bold text-white placeholder-white/70 text-center focus:outline-none focus:ring-2 focus:ring-white focus:border-white"
              placeholder="min"
              style={{ WebkitAppearance: 'none', MozAppearance: 'textfield' }}
              aria-label="Custom timer minutes"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={handleCustomClick}
            className="w-full h-full flex flex-col justify-center items-center"
            aria-label={
              customTimeLocked
                ? 'Custom timer (sign in to unlock)'
                : `Set timer to ${customMinutes} minutes`
            }
            title={customTimeLocked ? 'Sign in to set custom timer durations' : undefined}
          >
            <div className="text-sm font-medium flex items-center gap-1">
              {customTimeLocked && <Lock className="w-3.5 h-3.5 text-white/70" />}
              <span>Custom</span>
            </div>
            <div className="text-lg font-bold">
              {customTimeLocked ? 'Sign in' : `${customMinutes} min`}
            </div>
          </button>
        )}
      </div>
    </div>
  );
};


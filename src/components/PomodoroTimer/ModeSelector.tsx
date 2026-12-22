import React from 'react';
import { DEFAULT_PRESETS, SessionKind } from '../../utils/timerUtils';

interface ModeSelectorProps {
  selectedTime: number; // in seconds
  selectedKind?: SessionKind;
  onSelectPreset: (seconds: number, kind?: SessionKind) => void;
}

export const ModeSelector: React.FC<ModeSelectorProps> = ({ selectedTime, selectedKind, onSelectPreset }) => {
  const modes: Array<{ label: string; seconds: number; shortLabel: string; kind: SessionKind }> = [
    { 
      label: 'Pomodoro', 
      seconds: DEFAULT_PRESETS.POMODORO,
      shortLabel: 'pomodoro',
      kind: 'focus',
    },
    { 
      label: 'Short Break', 
      seconds: DEFAULT_PRESETS.SHORT_BREAK,
      shortLabel: 'short break',
      kind: 'break',
    },
    { 
      label: 'Long Break', 
      seconds: DEFAULT_PRESETS.MEDIUM_BREAK,
      shortLabel: 'long break',
      kind: 'break',
    },
  ];

  return (
    <div className="flex justify-center gap-2">
      {modes.map((mode) => {
        const isSelected =
          selectedTime === mode.seconds &&
          (selectedKind === undefined || selectedKind === mode.kind);
        
        return (
          <button
            key={mode.label}
            onClick={() => onSelectPreset(mode.seconds, mode.kind)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 ${
              isSelected
                ? 'bg-white text-gray-900 shadow-lg'
                : 'border border-white text-white hover:bg-white/10'
            }`}
            aria-label={`Set timer to ${mode.label}`}
          >
            {mode.shortLabel}
          </button>
        );
      })}
    </div>
  );
};

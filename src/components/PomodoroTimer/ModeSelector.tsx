import React from 'react';
import { DEFAULT_PRESETS, secondsToMinutes, SessionKind } from '../../utils/timerUtils';

interface ModeSelectorProps {
  selectedTime: number; // in seconds
  selectedKind?: SessionKind;
  onSelectPreset: (seconds: number, kind?: SessionKind) => void;
}

export const ModeSelector: React.FC<ModeSelectorProps> = ({
  selectedTime,
  selectedKind,
  onSelectPreset,
}) => {
  const baseModes: Array<{ label: string; seconds: number; kind: SessionKind }> = [
    {
      label: 'Focus',
      seconds: DEFAULT_PRESETS.POMODORO,
      kind: 'focus',
    },
    {
      label: 'Short Break',
      seconds: DEFAULT_PRESETS.SHORT_BREAK,
      kind: 'break',
    },
    {
      label: 'Long Break',
      seconds: DEFAULT_PRESETS.MEDIUM_BREAK,
      kind: 'break',
    },
  ];

  const matchesBase = baseModes.some(
    (m) => selectedTime === m.seconds && (selectedKind === undefined || selectedKind === m.kind)
  );

  // Preserve an active highlight if the user is running Deep Focus (30m) or a Custom focus session
  const modes = matchesBase
    ? baseModes
    : [
        {
          label:
            selectedTime === DEFAULT_PRESETS.EXTENDED
              ? 'Deep Focus'
              : `Focus (${secondsToMinutes(selectedTime)}m)`,
          seconds: selectedTime,
          kind: selectedKind ?? ('focus' as SessionKind),
        },
        ...baseModes.slice(1),
      ];

  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-full bg-black/35 backdrop-blur-md border border-white/15 shadow-lg"
      role="group"
      aria-label="Session mode"
    >
      {modes.map((mode) => {
        const isSelected =
          selectedTime === mode.seconds &&
          (selectedKind === undefined || selectedKind === mode.kind);

        return (
          <button
            key={`${mode.label}-${mode.seconds}`}
            type="button"
            onClick={() => onSelectPreset(mode.seconds, mode.kind)}
            className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-amber-400/70 ${
              isSelected
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-white/80 hover:text-white hover:bg-white/10'
            }`}
            aria-pressed={isSelected}
            aria-label={`Set timer to ${mode.label}`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
};

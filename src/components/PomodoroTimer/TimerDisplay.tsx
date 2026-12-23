import React from 'react';
import { formatTime } from '../../utils/timerUtils';

interface TimerDisplayProps {
  timeRemaining: number;
  isComplete: boolean;
  overlay?: boolean;
  endsAtLabel?: string;
  isPaused?: boolean;
}

export const TimerDisplay: React.FC<TimerDisplayProps> = ({
  timeRemaining,
  isComplete,
  overlay = false,
  endsAtLabel,
  isPaused = false,
}) => {
  return (
    <div className="text-center select-none">
      <div
        className={`font-mono font-semibold tabular-nums tracking-tight leading-none transition-colors duration-500 ${
          overlay
            ? 'text-7xl sm:text-8xl md:text-9xl lg:text-[11.5rem]'
            : 'text-7xl md:text-8xl'
        } ${
          isComplete
            ? overlay
              ? 'text-amber-200'
              : 'text-amber-600 dark:text-amber-400'
            : isPaused && overlay
              ? 'text-white/80'
              : overlay
                ? 'text-white'
                : 'text-gray-800 dark:text-gray-200'
        }`}
        style={
          overlay && !isComplete
            ? {
                textShadow: '0 6px 32px rgba(0, 0, 0, 0.52), 0 2px 10px rgba(0, 0, 0, 0.36)',
              }
            : overlay && isComplete
              ? {
                  textShadow:
                    '0 6px 32px rgba(0, 0, 0, 0.55), 0 0 36px rgba(251, 191, 36, 0.35)',
                }
              : undefined
        }
      >
        {formatTime(timeRemaining)}
      </div>
      {isComplete ? (
        <p
          className={`mt-3 text-sm sm:text-base font-medium tracking-wide uppercase ${
            overlay ? 'text-amber-200/90' : 'text-amber-600 dark:text-amber-400'
          }`}
          style={overlay ? { textShadow: '0 2px 12px rgba(0, 0, 0, 0.6)' } : undefined}
        >
          Session complete
        </p>
      ) : (
        (isPaused || endsAtLabel) && (
          <p
            className={`mt-3 text-xs sm:text-sm font-medium tracking-wide tabular-nums ${
              overlay ? 'text-white/65' : 'text-gray-500 dark:text-gray-400'
            }`}
            style={overlay ? { textShadow: '0 1px 10px rgba(0, 0, 0, 0.55)' } : undefined}
          >
            {isPaused ? 'Paused' : ''}
            {isPaused && endsAtLabel ? ' · ' : ''}
            {endsAtLabel ? `Ends at ${endsAtLabel}` : ''}
          </p>
        )
      )}
    </div>
  );
};


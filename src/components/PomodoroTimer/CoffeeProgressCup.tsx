import React from 'react';
import { SessionKind } from '../../utils/timerUtils';

interface CoffeeProgressCupProps {
  /** Progress percentage from 0 to 100 (0 = start, 100 = complete) */
  progressPercent: number;
  sessionKind: SessionKind;
  isRunning: boolean;
}

/**
 * Minimalist animated SVG coffee/tea mug that fills smoothly during focus
 * sessions (and gently empties during breaks) with soft rising steam.
 */
export const CoffeeProgressCup: React.FC<CoffeeProgressCupProps> = ({
  progressPercent,
  sessionKind,
  isRunning,
}) => {
  const clamped = Math.max(0, Math.min(100, progressPercent));
  // Focus fills the cup (0% -> 100%); break sips it down (100% -> 0%)
  const fillLevel = sessionKind === 'break' ? 100 - clamped : clamped;

  // Inner liquid box in SVG coordinates: y from 26 (top) to 64 (bottom), height = 38
  const liquidHeight = (fillLevel / 100) * 38;
  const liquidY = 64 - liquidHeight;

  const liquidColor = sessionKind === 'break' ? '#60a5fa' : '#d97706';
  const liquidCrema = sessionKind === 'break' ? '#93c5fd' : '#fbbf24';

  return (
    <div
      className="flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white shadow-lg"
      title={
        sessionKind === 'break'
          ? `Break progress: ${Math.round(clamped)}%`
          : `Focus brew progress: ${Math.round(clamped)}%`
      }
      aria-label={`Session progress ${Math.round(clamped)} percent`}
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="flex-shrink-0"
        aria-hidden="true"
      >
        {/* Gentle rising steam wisps while running */}
        {isRunning && fillLevel > 8 && (
          <g className="animate-pulse" stroke="rgba(255,255,255,0.75)" strokeWidth="3" strokeLinecap="round">
            <path d="M27 18 C25 13, 30 10, 28 5" />
            <path d="M38 16 C36 11, 41 8, 39 3" />
            <path d="M49 18 C47 13, 52 10, 50 5" />
          </g>
        )}

        <defs>
          <clipPath id="caffeination-mug-clip">
            <path d="M18 26 H58 V54 C58 60.5 52.5 64 46 64 H30 C23.5 64 18 60.5 18 54 V26 Z" />
          </clipPath>
        </defs>

        {/* Mug body subtle glass fill */}
        <path
          d="M18 26 H58 V54 C58 60.5 52.5 64 46 64 H30 C23.5 64 18 60.5 18 54 V26 Z"
          fill="rgba(255,255,255,0.12)"
        />

        {/* Animated coffee/tea liquid */}
        <g clipPath="url(#caffeination-mug-clip)">
          <rect
            x="16"
            y={liquidY}
            width="44"
            height={liquidHeight + 2}
            fill={liquidColor}
            style={{ transition: 'y 0.6s ease, height 0.6s ease' }}
          />
          {liquidHeight > 3 && (
            <rect
              x="16"
              y={liquidY}
              width="44"
              height="3.5"
              fill={liquidCrema}
              style={{ transition: 'y 0.6s ease' }}
            />
          )}
        </g>

        {/* Mug outline & handle */}
        <path
          d="M18 26 H58 V54 C58 60.5 52.5 64 46 64 H30 C23.5 64 18 60.5 18 54 V26 Z"
          stroke="white"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M58 32 H64 C68.5 32 71 35.5 71 40 C71 44.5 68.5 48 64 48 H58"
          stroke="white"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {/* Saucer line */}
        <path d="M14 70 H62" stroke="rgba(255,255,255,0.8)" strokeWidth="3.5" strokeLinecap="round" />
      </svg>

      <span className="text-xs font-semibold tabular-nums text-white/95">
        {Math.round(clamped)}%
      </span>
    </div>
  );
};

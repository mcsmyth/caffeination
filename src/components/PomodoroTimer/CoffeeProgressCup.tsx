import React from 'react';
import { BrewDrinkId, DEFAULT_BREW_DRINK_ID, getBrewDrinkById } from '../../config/brewDrinks';
import { SessionKind } from '../../utils/timerUtils';
import { AnimeDrinkIcon } from './AnimeDrinkIcon';

interface CoffeeProgressCupProps {
  /** Progress percentage from 0 to 100 (0 = start, 100 = complete) */
  progressPercent: number;
  sessionKind: SessionKind;
  isRunning: boolean;
  drinkId?: BrewDrinkId;
}

/**
 * Floating anime-style café brew progress indicator shown during running sessions.
 * Displays the chosen anime drink brewing live with rising steam and a progress bar.
 */
export const CoffeeProgressCup: React.FC<CoffeeProgressCupProps> = ({
  progressPercent,
  sessionKind,
  isRunning,
  drinkId = DEFAULT_BREW_DRINK_ID,
}) => {
  const clamped = Math.max(0, Math.min(100, progressPercent));
  const fillLevel = sessionKind === 'break' ? 100 - clamped : clamped;
  const drink = getBrewDrinkById(drinkId);

  return (
    <div
      className="flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/25 text-white shadow-xl"
      title={
        sessionKind === 'break'
          ? `Break progress: ${Math.round(clamped)}%`
          : `Brewing ${drink.name}: ${Math.round(clamped)}%`
      }
      aria-label={`Session progress ${Math.round(clamped)} percent`}
    >
      <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0">
        <AnimeDrinkIcon
          drinkId={drink.id}
          size={34}
          fillPercent={Math.max(15, fillLevel)}
          steaming={isRunning && sessionKind === 'focus'}
          sparkles={clamped >= 50}
        />
      </div>

      <div className="flex flex-col min-w-[78px]">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
          <span className="truncate max-w-[96px] text-white/95">
            {sessionKind === 'break' ? 'Sipping break' : drink.name.split(' ').slice(-1)[0]}
          </span>
          <span className="tabular-nums text-amber-300">{Math.round(clamped)}%</span>
        </div>
        <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden mt-1">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${clamped}%`,
              backgroundColor: sessionKind === 'break' ? '#60a5fa' : drink.accentColor,
            }}
          />
        </div>
      </div>
    </div>
  );
};

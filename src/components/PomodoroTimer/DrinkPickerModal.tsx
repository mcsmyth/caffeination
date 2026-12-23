import React from 'react';
import { Check, Lock, Sparkles, X } from 'lucide-react';
import {
  BREW_DRINKS,
  BrewDrink,
  BrewDrinkId,
  getDrinkUnlockHint,
  isDrinkUnlocked,
} from '../../config/brewDrinks';
import { AnimeDrinkIcon } from './AnimeDrinkIcon';

interface DrinkPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDrinkId: BrewDrinkId;
  onSelectDrink: (drinkId: BrewDrinkId) => void;
  isSignedIn: boolean;
  completedCards: number;
  onRequestSignIn?: () => void;
}

export const DrinkPickerModal: React.FC<DrinkPickerModalProps> = ({
  isOpen,
  onClose,
  selectedDrinkId,
  onSelectDrink,
  isSignedIn,
  completedCards,
  onRequestSignIn,
}) => {
  if (!isOpen) return null;

  const handleCardClick = (drink: BrewDrink, unlocked: boolean) => {
    if (unlocked) {
      onSelectDrink(drink.id);
      onClose();
      return;
    }
    if (drink.unlockRule === 'signed-in' && !isSignedIn && onRequestSignIn) {
      onClose();
      onRequestSignIn();
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#fffbf5] dark:bg-gray-900 shadow-2xl border border-amber-200/80 dark:border-gray-700 animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Choose a drink to brew"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-6 py-5 border-b border-amber-200/70 dark:border-gray-800 bg-gradient-to-r from-amber-50 to-orange-50/60 dark:from-gray-900 dark:to-gray-900">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span className="text-[11px] font-bold uppercase tracking-widest text-amber-700 dark:text-amber-400">
                  Kissaten Brew Menu
                </span>
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mt-0.5">
                Pick Your Focus Brew
              </h2>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                Finish a focus session to brew your cup and stamp your Loyalty Card. Resetting
                mid-brew spills it!
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-amber-100/70 dark:hover:bg-gray-800 transition-colors"
              aria-label="Close brew menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drink Cards Grid */}
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BREW_DRINKS.map((drink) => {
              const unlocked = isDrinkUnlocked(drink, { isSignedIn, completedCards });
              const isSelected = selectedDrinkId === drink.id && unlocked;
              const unlockHint = getDrinkUnlockHint(drink);
              const canClickForSignIn = !unlocked && drink.unlockRule === 'signed-in' && !isSignedIn;

              return (
                <button
                  key={drink.id}
                  type="button"
                  onClick={() => handleCardClick(drink, unlocked)}
                  disabled={!unlocked && !canClickForSignIn}
                  className={`relative flex items-center gap-3.5 p-3.5 rounded-xl border-2 text-left transition-all ${
                    isSelected
                      ? 'border-amber-500 bg-amber-50/90 dark:bg-amber-950/30 ring-2 ring-amber-300/60 dark:ring-amber-700/50 shadow-md'
                      : unlocked
                        ? 'border-amber-200/70 dark:border-gray-700 bg-white dark:bg-gray-800/80 hover:border-amber-400 dark:hover:border-amber-600 hover:shadow-sm'
                        : 'border-dashed border-gray-300 dark:border-gray-700 bg-gray-100/80 dark:bg-gray-800/40 opacity-75'
                  } ${!unlocked && !canClickForSignIn ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                  aria-pressed={isSelected}
                >
                  <div
                    className={`w-16 h-16 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      unlocked
                        ? 'bg-gradient-to-br from-amber-100/80 to-orange-100/60 dark:from-gray-700 dark:to-gray-800'
                        : 'bg-gray-200/80 dark:bg-gray-800 grayscale opacity-60'
                    }`}
                  >
                    <AnimeDrinkIcon
                      drinkId={drink.id}
                      size={56}
                      steaming={isSelected}
                      sparkles={unlocked}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-medium text-amber-700/80 dark:text-amber-400/80 tracking-wide">
                        {drink.japaneseLabel}
                      </span>
                      {isSelected ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                          <Check className="w-3 h-3" />
                          Selected
                        </span>
                      ) : !unlocked ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                          <Lock className="w-2.5 h-2.5" />
                          Locked
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-gray-400 dark:text-gray-500">
                          {drink.recommendedMinutes}m rec
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate mt-0.5">
                      {drink.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mt-0.5 leading-snug">
                      {unlocked ? drink.tagline : unlockHint}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};

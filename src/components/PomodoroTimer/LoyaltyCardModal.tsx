import React from 'react';
import { CheckCircle2, Gift, Sparkles, X } from 'lucide-react';
import { getBrewDrinkById } from '../../config/brewDrinks';
import {
  DailyBaristaOrder,
  getCurrentCardStamps,
  getNextCardRewardDrink,
  LoyaltyState,
  STAMPS_PER_CARD,
  TrayDrinkItem,
} from '../../utils/loyaltyUtils';
import { AnimeDrinkIcon, AnimeStampIcon } from './AnimeDrinkIcon';

interface LoyaltyCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  loyaltyState: LoyaltyState;
  dailyOrders: DailyBaristaOrder[];
  todayTray: TrayDrinkItem[];
  onOpenDrinkPicker: () => void;
}

const STAMP_ROTATIONS = [
  '-rotate-6',
  'rotate-3',
  '-rotate-3',
  'rotate-6',
  '-rotate-2',
  'rotate-2',
  '-rotate-6',
  'rotate-4',
  '-rotate-3',
  'rotate-2',
];

export const LoyaltyCardModal: React.FC<LoyaltyCardModalProps> = ({
  isOpen,
  onClose,
  loyaltyState,
  dailyOrders,
  todayTray,
  onOpenDrinkPicker,
}) => {
  if (!isOpen) return null;

  const currentStamps = getCurrentCardStamps(loyaltyState);
  const cardNumber = loyaltyState.completedCards + 1;
  const nextRewardDrink = getNextCardRewardDrink(loyaltyState.completedCards);
  const brewedCount = todayTray.filter((t) => !t.spilled).length;
  const spilledCount = todayTray.filter((t) => t.spilled).length;

  return (
    <>
      <div
        className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#fffaf0] dark:bg-gray-900 shadow-2xl border-2 border-amber-300/80 dark:border-amber-800/60 animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Caffeination Loyalty Punch Card"
        >
          {/* Kissaten Card Header */}
          <div className="relative px-6 pt-5 pb-4 border-b border-dashed border-amber-300/80 dark:border-gray-700 bg-gradient-to-br from-amber-100/90 via-orange-50/70 to-amber-50 dark:from-amber-950/40 dark:via-gray-900 dark:to-gray-900">
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-amber-900/70 dark:text-gray-400 hover:bg-amber-200/60 dark:hover:bg-gray-800 transition-colors"
              aria-label="Close loyalty card"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 text-[11px] font-bold uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Caffeination Kissaten · Stamp Card #{cardNumber}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-1 pr-8">
              <h2 className="text-2xl font-extrabold text-amber-950 dark:text-amber-50 tracking-tight">
                Loyalty Punch Card
              </h2>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-300 tabular-nums">
                {currentStamps} / {STAMPS_PER_CARD}
              </span>
            </div>
            <p className="text-xs text-amber-900/75 dark:text-gray-400 mt-1">
              Every completed focus session punches a stamp. Fill all 10 slots to unlock specialty
              anime café drinks!
            </p>
          </div>

          <div className="p-6 space-y-5">
            {/* 10-Stamp Tactile Punch Grid (2x5) */}
            <div className="rounded-2xl bg-white dark:bg-gray-800/80 border-2 border-amber-200/80 dark:border-gray-700 p-4 shadow-inner">
              <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
                {Array.from({ length: STAMPS_PER_CARD }, (_, idx) => {
                  const isFilled = idx < currentStamps;
                  const isRewardSlot = idx === STAMPS_PER_CARD - 1;
                  return (
                    <div
                      key={idx}
                      className={`relative aspect-square rounded-xl flex flex-col items-center justify-center border transition-all ${
                        isFilled
                          ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50'
                          : isRewardSlot
                            ? 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-300/80 dark:border-amber-800/60 border-dashed'
                            : 'bg-amber-50/30 dark:bg-gray-900/40 border-amber-200/60 dark:border-gray-700 border-dashed'
                      }`}
                      title={
                        isFilled
                          ? `Stamp #${idx + 1} earned`
                          : isRewardSlot
                            ? 'Stamp #10 — Card Complete Reward!'
                            : `Slot #${idx + 1}`
                      }
                    >
                      <AnimeStampIcon
                        filled={isFilled}
                        isRewardSlot={isRewardSlot}
                        size={42}
                        className={isFilled ? `transform ${STAMP_ROTATIONS[idx]}` : 'text-amber-700 dark:text-amber-500'}
                      />
                      <span className="text-[9px] font-bold text-amber-800/60 dark:text-gray-500 mt-0.5 tabular-nums">
                        {isRewardSlot ? 'REWARD' : `#${idx + 1}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Next Reward Strip */}
              <div className="mt-4 pt-3.5 border-t border-dashed border-amber-200 dark:border-gray-700 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {nextRewardDrink ? (
                    <div className="w-10 h-10 rounded-lg bg-amber-100/80 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
                      <AnimeDrinkIcon drinkId={nextRewardDrink.id} size={34} sparkles={false} />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                      <Gift className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                      Card #{cardNumber} Reward
                    </p>
                    <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                      {nextRewardDrink
                        ? `Unlock ${nextRewardDrink.name}`
                        : 'Master Brewer Gold Star (+1 Card)'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDrinkPicker();
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors flex-shrink-0"
                >
                  Brew Menu
                </button>
              </div>
            </div>

            {/* Gentle Daily Barista Orders */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900/80 dark:text-amber-300">
                  Daily Barista Orders (Bonus Stamps)
                </h3>
                <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                  {loyaltyState.totalStamps} lifetime stamps · {loyaltyState.completedCards} card
                  {loyaltyState.completedCards === 1 ? '' : 's'}
                </span>
              </div>
              <div className="space-y-2">
                {dailyOrders.map((order) => (
                  <div
                    key={order.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                      order.completed
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-white dark:bg-gray-800/60 border-amber-200/70 dark:border-gray-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2
                        className={`w-4 h-4 flex-shrink-0 ${
                          order.completed
                            ? 'text-emerald-500'
                            : 'text-gray-300 dark:text-gray-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-bold ${
                            order.completed
                              ? 'text-emerald-800 dark:text-emerald-300 line-through'
                              : 'text-gray-900 dark:text-gray-100'
                          }`}
                        >
                          {order.title}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                          {order.description}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                        order.completed
                          ? 'bg-emerald-500 text-white'
                          : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {order.completed ? 'Stamped!' : `+${order.bonusStamps} stamp`}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Today's Café Tray */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900/80 dark:text-amber-300">
                  Today&apos;s Café Tray
                </h3>
                <span className="text-[11px] text-gray-500 dark:text-gray-400">
                  {brewedCount} brewed{spilledCount > 0 ? ` · ${spilledCount} spilled` : ''}
                </span>
              </div>
              {todayTray.length === 0 ? (
                <div className="rounded-xl border border-dashed border-amber-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/40 p-4 text-center text-xs text-gray-500 dark:text-gray-400">
                  Your tray is empty today. Start a focus session to brew your first anime cup!
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-amber-100/50 dark:bg-gray-800/70 border border-amber-200/70 dark:border-gray-700">
                  {todayTray.map((item) => {
                    const drink = getBrewDrinkById(item.drinkId);
                    const mins = Math.max(1, Math.round(item.durationSeconds / 60));
                    const timeStr = new Date(item.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <div
                        key={item.id}
                        className={`flex flex-col items-center p-1.5 rounded-lg border ${
                          item.spilled
                            ? 'bg-slate-100/80 dark:bg-slate-900/60 border-slate-300 dark:border-slate-700'
                            : 'bg-white/90 dark:bg-gray-900/70 border-amber-200 dark:border-gray-700'
                        }`}
                        title={
                          item.spilled
                            ? `${drink.name} (Spilled after ${mins}m at ${timeStr})`
                            : `${drink.name} (${mins}m brewed at ${timeStr})`
                        }
                      >
                        <AnimeDrinkIcon
                          drinkId={item.drinkId}
                          size={38}
                          spilled={item.spilled}
                          sparkles={!item.spilled}
                        />
                        <span className="text-[9px] font-semibold text-gray-500 dark:text-gray-400 tabular-nums mt-0.5">
                          {item.spilled ? 'Spilled' : `${mins}m`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

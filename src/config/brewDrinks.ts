export type BrewDrinkId =
  | 'pour-over'
  | 'espresso'
  | 'matcha-latte'
  | 'strawberry-milk'
  | 'cold-brew'
  | 'honey-cortado';

export interface BrewDrink {
  id: BrewDrinkId;
  name: string;
  japaneseLabel: string;
  tagline: string;
  recommendedMinutes: number;
  accentColor: string;
  liquidFrom: string;
  liquidTo: string;
  foamColor: string;
  /**
   * Unlock requirement:
   * - 'free': available immediately to guests and signed-in users
   * - 'signed-in': unlocked immediately upon signing in
   * - 'cards': unlocked after completing `requiredCompletedCards` full 10-stamp Loyalty Cards
   */
  unlockRule: 'free' | 'signed-in' | 'cards';
  requiredCompletedCards?: number;
}

export const DEFAULT_BREW_DRINK_ID: BrewDrinkId = 'pour-over';

export const BREW_DRINKS: BrewDrink[] = [
  {
    id: 'pour-over',
    name: 'Classic Pour-Over',
    japaneseLabel: 'ハンドドリップ',
    tagline: 'Crisp single-origin roast for classic 25m focus',
    recommendedMinutes: 25,
    accentColor: '#d97706',
    liquidFrom: '#92400e',
    liquidTo: '#451a03',
    foamColor: '#fde68a',
    unlockRule: 'free',
  },
  {
    id: 'espresso',
    name: 'Double Espresso',
    japaneseLabel: 'エスプレッソ',
    tagline: 'Rich golden crema for quick sprints',
    recommendedMinutes: 15,
    accentColor: '#b45309',
    liquidFrom: '#78350f',
    liquidTo: '#29150a',
    foamColor: '#fbbf24',
    unlockRule: 'free',
  },
  {
    id: 'matcha-latte',
    name: 'Kyoto Matcha Latte',
    japaneseLabel: '抹茶ラテ',
    tagline: 'Whisked ceremonial emerald matcha & silky milk',
    recommendedMinutes: 30,
    accentColor: '#16a34a',
    liquidFrom: '#4ade80',
    liquidTo: '#166534',
    foamColor: '#ecfdf5',
    unlockRule: 'signed-in',
  },
  {
    id: 'strawberry-milk',
    name: 'Ichigo Cream Latte',
    japaneseLabel: 'いちごミルク',
    tagline: 'Sweet kissaten strawberry milk with fluffy cream',
    recommendedMinutes: 25,
    accentColor: '#ec4899',
    liquidFrom: '#f9a8d4',
    liquidTo: '#db2777',
    foamColor: '#fff1f2',
    unlockRule: 'cards',
    requiredCompletedCards: 1,
  },
  {
    id: 'cold-brew',
    name: 'Midnight Cold Brew',
    japaneseLabel: '水出しコーヒー',
    tagline: 'Slow-steeped over crystal ice for deep work',
    recommendedMinutes: 45,
    accentColor: '#6366f1',
    liquidFrom: '#7c2d12',
    liquidTo: '#1e1b4b',
    foamColor: '#c7d2fe',
    unlockRule: 'cards',
    requiredCompletedCards: 2,
  },
  {
    id: 'honey-cortado',
    name: 'Golden Honey Cortado',
    japaneseLabel: 'ハニーコルタド',
    tagline: 'Velvety espresso swirled with wildflower honey',
    recommendedMinutes: 30,
    accentColor: '#eab308',
    liquidFrom: '#f59e0b',
    liquidTo: '#92400e',
    foamColor: '#fef9c3',
    unlockRule: 'cards',
    requiredCompletedCards: 3,
  },
];

export const ALLOWED_BREW_DRINK_IDS: BrewDrinkId[] = BREW_DRINKS.map((d) => d.id);

export const getBrewDrinkById = (id: string | undefined): BrewDrink => {
  const found = BREW_DRINKS.find((d) => d.id === id);
  return found ?? BREW_DRINKS[0];
};

export const isDrinkUnlocked = (
  drink: BrewDrink,
  options: { isSignedIn: boolean; completedCards: number }
): boolean => {
  if (drink.unlockRule === 'free') return true;
  if (drink.unlockRule === 'signed-in') return options.isSignedIn || options.completedCards >= 1;
  const req = drink.requiredCompletedCards ?? 1;
  return options.completedCards >= req;
};

export const getDrinkUnlockHint = (drink: BrewDrink): string => {
  if (drink.unlockRule === 'free') return 'Unlocked';
  if (drink.unlockRule === 'signed-in') return 'Sign in (or complete 1 Loyalty Card)';
  const req = drink.requiredCompletedCards ?? 1;
  return `Complete ${req} Loyalty Card${req === 1 ? '' : 's'}`;
};

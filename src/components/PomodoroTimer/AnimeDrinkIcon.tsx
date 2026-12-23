import React from 'react';
import { BrewDrinkId } from '../../config/brewDrinks';

interface AnimeDrinkIconProps {
  drinkId: BrewDrinkId;
  size?: number;
  className?: string;
  /** 0..100 fill level for live brewing progress; defaults to 100 (full drink) */
  fillPercent?: number;
  /** Show rising anime steam wisps */
  steaming?: boolean;
  /** Cute chilled/spilled anime cup state when a focus session is abandoned early */
  spilled?: boolean;
  /** Show anime sparkle glints */
  sparkles?: boolean;
}

/**
 * Custom cel-shaded anime / kissaten SVG illustrations for each Caffeination drink.
 * Crisp espresso linework (#2c1810), two-tone shading, glossy specular highlights,
 * cute kawaii blush/steam, and 100% vector crispness at every scale.
 */
export const AnimeDrinkIcon: React.FC<AnimeDrinkIconProps> = ({
  drinkId,
  size = 48,
  className = '',
  fillPercent = 100,
  steaming = false,
  spilled = false,
  sparkles = true,
}) => {
  const pct = Math.max(8, Math.min(100, fillPercent));
  const stroke = '#2c1810';

  // Spilled / chilled anime cup state (gentle playful visual when abandoned mid-brew)
  if (spilled) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        {/* Puddle */}
        <ellipse cx="42" cy="52" rx="16" ry="5" fill="#92400e" opacity="0.65" />
        <ellipse cx="45" cy="51" rx="9" ry="2.5" fill="#b45309" opacity="0.55" />
        {/* Tipped ceramic mug */}
        <g transform="rotate(62 28 38)">
          <path
            d="M16 20 H40 L37 47 C36.5 50 33 52 28 52 C23 52 19.5 50 19 47 Z"
            fill="#f5ebe0"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M40 26 C46 26 47 37 40 38"
            stroke={stroke}
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
          {/* Sad kawaii face >_< */}
          <path d="M23 33 L26 35 L23 37" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M33 33 L30 35 L33 37" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M26 41 Q28 39 30 41" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </g>
        {/* Anime sweatdrop / chill lines */}
        <path
          d="M50 14 C50 14 55 21 55 24 C55 26.8 52.8 29 50 29 C47.2 29 45 26.8 45 24 C45 21 50 14 50 14 Z"
          fill="#60a5fa"
          stroke={stroke}
          strokeWidth="1.8"
        />
        <ellipse cx="48.5" cy="23.5" rx="1.2" ry="2" fill="#ffffff" opacity="0.85" />
      </svg>
    );
  }

  // Compute liquid top Y inside cup body (y=24..50)
  const cupTop = 24;
  const cupBottom = 50;
  const liquidTop = cupBottom - ((cupBottom - cupTop) * pct) / 100;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Rising anime steam wisps */}
      {steaming && drinkId !== 'cold-brew' && (
        <g stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.9">
          <path d="M24 16 C22 12 26 9 24 5" className="animate-pulse" />
          <path d="M32 14 C30 10 34 7 32 3" className="animate-pulse" />
          <path d="M40 16 C38 12 42 9 40 5" className="animate-pulse" />
        </g>
      )}

      {/* Anime 4-point sparkles */}
      {sparkles && (
        <g fill="#fef08a" stroke={stroke} strokeWidth="0.9">
          <path d="M53 13 L54.5 16.5 L58 18 L54.5 19.5 L53 23 L51.5 19.5 L48 18 L51.5 16.5 Z" />
          <path d="M11 21 L12 23.2 L14.2 24.2 L12 25.2 L11 27.4 L10 25.2 L7.8 24.2 L10 23.2 Z" />
        </g>
      )}

      {/* 1. Classic Pour-Over — Warm kissaten ceramic mug + golden amber brew */}
      {drinkId === 'pour-over' && (
        <g>
          {/* Saucer */}
          <ellipse cx="30" cy="54" rx="20" ry="4.5" fill="#fde68a" stroke={stroke} strokeWidth="2.2" />
          {/* Handle */}
          <path
            d="M44 27 C52 27 53 41 43 42"
            stroke={stroke}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M44 29 C50 29 50.5 39 43 40"
            stroke="#fff7ed"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />
          {/* Mug Body */}
          <path
            d="M15 22 H45 L42 48 C41.4 51.5 36.5 53.5 30 53.5 C23.5 53.5 18.6 51.5 18 48 Z"
            fill="#fff7ed"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Cel shadow on right side of mug */}
          <path
            d="M36 22 H45 L42 48 C41.6 50.6 38.5 52.3 34.5 53 L36 22 Z"
            fill="#fed7aa"
            opacity="0.55"
          />
          {/* Coffee surface ellipse */}
          <ellipse cx="30" cy="22" rx="15" ry="4.2" fill="#92400e" stroke={stroke} strokeWidth="2.2" />
          <ellipse cx="27" cy="21.5" rx="7" ry="1.8" fill="#d97706" opacity="0.7" />
          <ellipse cx="23" cy="21" rx="2.5" ry="0.9" fill="#fef3c7" opacity="0.9" />
          {/* Kawaii café face */}
          <circle cx="24" cy="36" r="1.9" fill={stroke} />
          <circle cx="36" cy="36" r="1.9" fill={stroke} />
          <circle cx="23.4" cy="35.3" r="0.6" fill="#ffffff" />
          <circle cx="35.4" cy="35.3" r="0.6" fill="#ffffff" />
          <ellipse cx="20.5" cy="38.5" rx="2.2" ry="1.2" fill="#fda4af" opacity="0.75" />
          <ellipse cx="39.5" cy="38.5" rx="2.2" ry="1.2" fill="#fda4af" opacity="0.75" />
          <path d="M27.5 38.5 Q30 41.2 32.5 38.5" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" fill="none" />
          {/* Glossy specular bar */}
          <rect x="19" y="27" width="2.4" height="10" rx="1.2" fill="#ffffff" opacity="0.85" />
        </g>
      )}

      {/* 2. Double Espresso — Cute compact demitasse cup with golden crema */}
      {drinkId === 'espresso' && (
        <g>
          <ellipse cx="31" cy="54" rx="18" ry="4" fill="#d6d3d1" stroke={stroke} strokeWidth="2.2" />
          <path d="M44 31 C51 31 51 43 43 43" stroke={stroke} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path
            d="M17 27 H45 L42 48 C41.3 51.5 36.8 53 31 53 C25.2 53 20.7 51.5 20 48 Z"
            fill="#44403c"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Gold accent band */}
          <path d="M18.2 33 H43.8" stroke="#f59e0b" strokeWidth="2.2" />
          {/* Rich crema top */}
          <ellipse cx="31" cy="27" rx="14" ry="4" fill="#d97706" stroke={stroke} strokeWidth="2.2" />
          <ellipse cx="31" cy="26.8" rx="9.5" ry="2.2" fill="#fbbf24" opacity="0.85" />
          {/* Cute energized sparkle eyes */}
          <circle cx="25.5" cy="40.5" r="1.9" fill="#fef3c7" />
          <circle cx="36.5" cy="40.5" r="1.9" fill="#fef3c7" />
          <path d="M29 43 Q31 45 33 43" stroke="#fef3c7" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <ellipse cx="22" cy="42.5" rx="2" ry="1.1" fill="#fb7185" opacity="0.8" />
          <ellipse cx="40" cy="42.5" rx="2" ry="1.1" fill="#fb7185" opacity="0.8" />
        </g>
      )}

      {/* 3. Kyoto Matcha Latte — Layered emerald matcha glass with cream heart foam */}
      {drinkId === 'matcha-latte' && (
        <g>
          {/* Glass body */}
          <path
            d="M17 19 H47 L43 52 C42.6 54.5 37.5 56 32 56 C26.5 56 21.4 54.5 21 52 Z"
            fill="#ecfdf5"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Matcha emerald gradient layer */}
          <path
            d={`M18.8 ${Math.max(25, liquidTop)} H45.2 L42.5 51.5 C42.1 53.5 37.3 54.8 32 54.8 C26.7 54.8 21.9 53.5 21.5 51.5 Z`}
            fill="#22c55e"
          />
          <path
            d="M20.2 38 H43.8 L42.5 51.5 C42.1 53.5 37.3 54.8 32 54.8 C26.7 54.8 21.9 53.5 21.5 51.5 Z"
            fill="#15803d"
            opacity="0.7"
          />
          {/* Fluffy milk foam cap */}
          <ellipse cx="32" cy="20" rx="15" ry="4.5" fill="#ffffff" stroke={stroke} strokeWidth="2.2" />
          {/* Little matcha leaf garnish */}
          <path d="M32 19 C35 14 41 14 41 17 C39 20 35 20.5 32 19 Z" fill="#4ade80" stroke={stroke} strokeWidth="1.5" />
          {/* Kawaii happy closed eyes ^_^ */}
          <path d="M24 36 Q26 33.5 28 36" stroke={stroke} strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M36 36 Q38 33.5 40 36" stroke={stroke} strokeWidth="2" strokeLinecap="round" fill="none" />
          <ellipse cx="22.5" cy="38.5" rx="2.2" ry="1.2" fill="#fda4af" opacity="0.8" />
          <ellipse cx="41.5" cy="38.5" rx="2.2" ry="1.2" fill="#fda4af" opacity="0.8" />
          <path d="M30 39 Q32 41.2 34 39" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" fill="none" />
          {/* Specular glass reflection */}
          <rect x="21" y="26" width="2.5" height="20" rx="1.25" fill="#ffffff" opacity="0.6" />
        </g>
      )}

      {/* 4. Ichigo Cream Latte — Japanese kissaten pastel pink strawberry milk with whipped cream & strawberry */}
      {drinkId === 'strawberry-milk' && (
        <g>
          {/* Straw */}
          <path d="M40 8 L35 23" stroke="#f43f5e" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M40 8 L35 23" stroke="#ffffff" strokeWidth="1" strokeDasharray="2 3" strokeLinecap="round" />
          {/* Tall rounded glass */}
          <path
            d="M18 23 H46 L43 52 C42.6 54.6 37.5 56 32 56 C26.5 56 21.4 54.6 21 52 Z"
            fill="#fff1f2"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Pink strawberry milk swirl */}
          <path
            d="M19.5 32 Q26 29 32 32 T44.5 32 L42.5 51.5 C42.1 53.5 37.3 54.8 32 54.8 C26.7 54.8 21.9 53.5 21.5 51.5 Z"
            fill="#f472b6"
          />
          {/* Strawberry puree bottom */}
          <path
            d="M20.8 45 Q26 43 32 45 T43.2 45 L42.5 51.5 C42.1 53.5 37.3 54.8 32 54.8 C26.7 54.8 21.9 53.5 21.5 51.5 Z"
            fill="#e11d48"
            opacity="0.75"
          />
          {/* Whipped cream cloud */}
          <path
            d="M18 23 C18 18 23 16 26 17 C28 13 36 13 38 17 C42 16 46 19 46 23 Z"
            fill="#ffffff"
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          {/* Mini anime strawberry on top */}
          <path d="M29 14 C29 10.5 35 10.5 35 14 C35 17 32 19 32 19 C32 19 29 17 29 14 Z" fill="#f43f5e" stroke={stroke} strokeWidth="1.5" />
          <path d="M30 11.5 L32 10 L34 11.5" stroke="#22c55e" strokeWidth="1.6" strokeLinecap="round" />
          {/* Kawaii face */}
          <circle cx="26" cy="39" r="1.8" fill={stroke} />
          <circle cx="38" cy="39" r="1.8" fill={stroke} />
          <circle cx="25.4" cy="38.3" r="0.6" fill="#ffffff" />
          <circle cx="37.4" cy="38.3" r="0.6" fill="#ffffff" />
          <path d="M30 41.5 Q32 43.5 34 41.5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <rect x="21.5" y="28" width="2.2" height="17" rx="1.1" fill="#ffffff" opacity="0.65" />
        </g>
      )}

      {/* 5. Midnight Cold Brew — Tall glass, translucent crystal ice cubes, twilight amber-indigo brew */}
      {drinkId === 'cold-brew' && (
        <g>
          {/* Straw */}
          <path d="M24 7 L29 22" stroke="#818cf8" strokeWidth="3" strokeLinecap="round" />
          {/* Tall tumbler */}
          <path
            d="M18 18 H46 L43 53 C42.7 55 37.8 56.5 32 56.5 C26.2 56.5 21.3 55 21 53 Z"
            fill="#312e81"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Amber coffee upper swirl */}
          <path
            d="M19.2 24 H44.8 L43.4 42 Q37 45 32 42 T20.6 42 Z"
            fill="#92400e"
            opacity="0.9"
          />
          {/* Floating crystal ice cubes */}
          <rect x="22" y="21" width="9" height="8" rx="2" transform="rotate(-12 22 21)" fill="#e0e7ff" stroke={stroke} strokeWidth="1.6" opacity="0.9" />
          <rect x="33" y="22" width="9" height="8" rx="2" transform="rotate(14 33 22)" fill="#c7d2fe" stroke={stroke} strokeWidth="1.6" opacity="0.9" />
          {/* Rim */}
          <ellipse cx="32" cy="18" rx="14" ry="3.5" fill="#c7d2fe" fillOpacity="0.45" stroke={stroke} strokeWidth="2.2" />
          {/* Cool calm anime face */}
          <circle cx="26.5" cy="40" r="1.8" fill="#fef3c7" />
          <circle cx="37.5" cy="40" r="1.8" fill="#fef3c7" />
          <path d="M30 43 Q32 44.8 34 43" stroke="#fef3c7" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <rect x="21.5" y="25" width="2.2" height="22" rx="1.1" fill="#ffffff" opacity="0.45" />
        </g>
      )}

      {/* 6. Golden Honey Cortado — Fluted anime glass with honey swirl & starlight */}
      {drinkId === 'honey-cortado' && (
        <g>
          <path
            d="M16 21 H48 L43 52 C42.4 54.8 37.5 56 32 56 C26.5 56 21.6 54.8 21 52 Z"
            fill="#fef3c7"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Rich honey-amber body */}
          <path
            d="M18.2 30 H45.8 L42.5 51.5 C42 53.6 37.3 54.8 32 54.8 C26.7 54.8 22 53.6 21.5 51.5 Z"
            fill="#f59e0b"
          />
          <path
            d="M20.2 42 Q26 39 32 42 T43.8 42 L42.5 51.5 C42 53.6 37.3 54.8 32 54.8 C26.7 54.8 22 53.6 21.5 51.5 Z"
            fill="#b45309"
          />
          {/* Silky microfoam */}
          <ellipse cx="32" cy="21" rx="16" ry="4.4" fill="#fffbeb" stroke={stroke} strokeWidth="2.2" />
          {/* Golden honey drizzle swirl */}
          <path d="M24 21 Q28 18.5 32 21 T40 21" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          {/* Kawaii smiling eyes */}
          <circle cx="26" cy="36.5" r="1.9" fill={stroke} />
          <circle cx="38" cy="36.5" r="1.9" fill={stroke} />
          <circle cx="25.4" cy="35.8" r="0.6" fill="#ffffff" />
          <circle cx="37.4" cy="35.8" r="0.6" fill="#ffffff" />
          <ellipse cx="22.5" cy="39" rx="2.1" ry="1.1" fill="#fb7185" opacity="0.75" />
          <ellipse cx="41.5" cy="39" rx="2.1" ry="1.1" fill="#fb7185" opacity="0.75" />
          <path d="M29.5 39.2 Q32 41.8 34.5 39.2" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" fill="none" />
          <rect x="20.5" y="27" width="2.4" height="18" rx="1.2" fill="#ffffff" opacity="0.65" />
        </g>
      )}
    </svg>
  );
};

/**
 * Cute anime Japanese kissaten hanko stamp icon (steaming coffee bean + star)
 * used on the 10-stamp Loyalty Punch Card!
 */
export const AnimeStampIcon: React.FC<{
  filled?: boolean;
  isRewardSlot?: boolean;
  size?: number;
  className?: string;
}> = ({ filled = true, isRewardSlot = false, size = 40, className = '' }) => {
  if (!filled) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <circle
          cx="24"
          cy="24"
          r="20"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="4 4"
          opacity="0.45"
        />
        {isRewardSlot ? (
          <path
            d="M24 12 L27 19.5 L35 20.5 L29 25.8 L30.8 34 L24 29.8 L17.2 34 L19 25.8 L13 20.5 L21 19.5 Z"
            stroke="#f59e0b"
            strokeWidth="2"
            strokeLinejoin="round"
            fill="#fef3c7"
            fillOpacity="0.4"
          />
        ) : (
          <path
            d="M17 19 H31 L29.5 31 C29.2 33 26.8 34 24 34 C21.2 34 18.8 33 18.5 31 Z"
            stroke="currentColor"
            strokeWidth="1.8"
            opacity="0.35"
          />
        )}
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Hanko ink ring */}
      <circle
        cx="24"
        cy="24"
        r="20"
        fill={isRewardSlot ? '#fef3c7' : '#fff1f2'}
        stroke={isRewardSlot ? '#d97706' : '#e11d48'}
        strokeWidth="2.8"
      />
      <circle
        cx="24"
        cy="24"
        r="16.5"
        stroke={isRewardSlot ? '#f59e0b' : '#fb7185'}
        strokeWidth="1.2"
        strokeDasharray="2.5 2.5"
      />
      {/* Cute steaming coffee bean / crown star */}
      {isRewardSlot ? (
        <path
          d="M24 11 L27.3 19.2 L36 20 L29.4 25.8 L31.4 34.4 L24 29.8 L16.6 34.4 L18.6 25.8 L12 20 L20.7 19.2 Z"
          fill="#f59e0b"
          stroke="#92400e"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : (
        <g>
          {/* Kawaii roasted coffee bean stamp */}
          <ellipse
            cx="24"
            cy="25"
            rx="9"
            ry="11"
            transform="rotate(-18 24 25)"
            fill="#e11d48"
            stroke="#881337"
            strokeWidth="1.8"
          />
          <path
            d="M20 16 Q25 24 27 34"
            stroke="#fff1f2"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Tiny anime glint */}
          <path
            d="M35 12 L36 14.2 L38.2 15.2 L36 16.2 L35 18.4 L34 16.2 L31.8 15.2 L34 14.2 Z"
            fill="#f59e0b"
          />
        </g>
      )}
    </svg>
  );
};

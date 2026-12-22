import React, { useState, useEffect } from 'react';
import { getImageById, getCoffeeShopImageUrl } from '../../config/coffeeShopImages';
import {
  CUSTOM_SCENE_ID,
  getAmbientLightingEnabled,
  getSelectedCoffeeShopImageId,
  VISUAL_PREFS_CHANGED_EVENT,
} from '../../utils/settingsUtils';
import { getCachedCustomBackground } from '../../db/store';

interface CoffeeMugProps {
  children?: React.ReactNode;
}

const getTimeOfDayTint = (hour: number): string => {
  if (hour >= 6 && hour < 12) {
    // Soft golden morning sunlight
    return 'radial-gradient(circle at top right, rgba(251, 191, 36, 0.22), rgba(0, 0, 0, 0.22))';
  }
  if (hour >= 12 && hour < 17) {
    // Crisp neutral afternoon light
    return 'linear-gradient(to bottom, rgba(255, 255, 255, 0.06), rgba(0, 0, 0, 0.28))';
  }
  if (hour >= 17 && hour < 21) {
    // Warm amber sunset café glow
    return 'radial-gradient(circle at top left, rgba(249, 115, 22, 0.26), rgba(30, 27, 75, 0.35))';
  }
  // Tranquil midnight blue-indigo night mood
  return 'linear-gradient(to bottom, rgba(15, 23, 42, 0.48), rgba(30, 27, 75, 0.52))';
};

export const resolveCoffeeShopBackgroundUrl = (): string => {
  const selectedImageId = getSelectedCoffeeShopImageId();
  if (selectedImageId === CUSTOM_SCENE_ID) {
    const custom = getCachedCustomBackground();
    if (custom?.dataUrl) {
      return custom.dataUrl;
    }
  }
  const selectedImage = getImageById(selectedImageId) ?? getImageById('coffee-shop-1');
  return selectedImage ? getCoffeeShopImageUrl(selectedImage.filename) : '';
};

export const CoffeeMug: React.FC<CoffeeMugProps> = ({ children }) => {
  const [imagePath, setImagePath] = useState<string>(resolveCoffeeShopBackgroundUrl);
  const [ambientLighting, setAmbientLighting] = useState<boolean>(getAmbientLightingEnabled);
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());

  useEffect(() => {
    const refreshImage = () => {
      setImagePath(resolveCoffeeShopBackgroundUrl());
    };
    const refreshVisualPrefs = () => {
      setAmbientLighting(getAmbientLightingEnabled());
    };

    refreshImage();
    window.addEventListener('coffeeShopImageChanged', refreshImage);
    window.addEventListener(VISUAL_PREFS_CHANGED_EVENT, refreshVisualPrefs);

    const hourTimer = setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60_000 * 10);

    return () => {
      window.removeEventListener('coffeeShopImageChanged', refreshImage);
      window.removeEventListener(VISUAL_PREFS_CHANGED_EVENT, refreshVisualPrefs);
      clearInterval(hourTimer);
    };
  }, []);

  if (!imagePath) {
    return (
      <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-gray-900">
        <div className="absolute inset-0 flex items-center justify-center text-white">
          Loading...
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden">
      {/* Coffee Shop Image - Full coverage */}
      <img
        src={imagePath}
        alt="Lo-Fi Coffee Shop"
        className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        style={{
          objectPosition: 'center',
          display: 'block',
        }}
        onError={(e) => {
          console.error('Failed to load coffee shop image:', imagePath);
          (e.target as HTMLImageElement).style.display = 'none';
        }}
      />
      {/* Stronger gradient overlay for better text readability */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/20 to-black/40 pointer-events-none" />

      {/* Optional subtle Time-of-Day Ambient Lighting Tint */}
      {ambientLighting && (
        <div
          className="absolute inset-0 pointer-events-none transition-all duration-1000"
          style={{ background: getTimeOfDayTint(currentHour) }}
          aria-hidden="true"
        />
      )}

      {/* Direct children - no wrapper container */}
      {children}
    </div>
  );
};


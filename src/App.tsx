import React, { useState, useEffect } from 'react';
import { PomodoroTimer } from './components/PomodoroTimer';
import { AuthProvider } from './contexts/AuthContext';
import { DARK_MODE_SYNCED_EVENT } from './sync/preferencesAdapter';
import { getInitialDarkMode, applyDarkMode } from './utils/darkModeUtils';

function App() {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(getInitialDarkMode());

  // Apply dark mode on mount and whenever it changes
  useEffect(() => {
    applyDarkMode(isDarkMode);
  }, [isDarkMode]);

  // Reflect remote cloud-synced dark mode changes immediately
  useEffect(() => {
    const handleDarkModeSynced = (e: Event) => {
      const custom = e as CustomEvent<{ isDarkMode: boolean }>;
      if (custom.detail && typeof custom.detail.isDarkMode === 'boolean') {
        setIsDarkMode(custom.detail.isDarkMode);
      }
    };
    window.addEventListener(DARK_MODE_SYNCED_EVENT, handleDarkModeSynced);
    return () => {
      window.removeEventListener(DARK_MODE_SYNCED_EVENT, handleDarkModeSynced);
    };
  }, []);

  return (
    <AuthProvider>
      <div className="min-h-screen">
        <PomodoroTimer isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} />
      </div>
    </AuthProvider>
  );
}

export default App;


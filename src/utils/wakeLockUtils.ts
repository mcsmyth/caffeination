/**
 * Screen Wake Lock helper so the device display stays awake during active focus sessions.
 */

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

const WAKE_LOCK_STORAGE_KEY = 'pomodoro_wake_lock_enabled';
export const WAKE_LOCK_CHANGED_EVENT = 'wakeLockSettingChanged';

export const isWakeLockSupported = (): boolean =>
  typeof navigator !== 'undefined' && 'wakeLock' in navigator;

export const getWakeLockEnabled = (): boolean => {
  try {
    const saved = localStorage.getItem(WAKE_LOCK_STORAGE_KEY);
    if (saved !== null) return saved === 'true';
  } catch {}
  return true; // Default on when browser supports it
};

export const setWakeLockEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(WAKE_LOCK_STORAGE_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent(WAKE_LOCK_CHANGED_EVENT, { detail: { enabled } }));
  } catch (error) {
    console.error('Error saving wake lock setting:', error);
  }
};

class WakeLockManager {
  private sentinel: WakeLockSentinelLike | null = null;

  public async acquire(): Promise<boolean> {
    if (!isWakeLockSupported()) return false;
    if (this.sentinel && !this.sentinel.released) return true;
    try {
      const nav = navigator as unknown as NavigatorWithWakeLock;
      if (!nav.wakeLock) return false;
      this.sentinel = await nav.wakeLock.request('screen');
      return true;
    } catch {
      // Browsers may reject wake lock if document isn't visible or low battery
      return false;
    }
  }

  public async release(): Promise<void> {
    if (!this.sentinel) return;
    const current = this.sentinel;
    this.sentinel = null;
    try {
      if (!current.released) {
        await current.release();
      }
    } catch {}
  }
}

export const wakeLockManager = new WakeLockManager();

/**
 * Registers the offline-first PWA service worker in production builds.
 */
export const registerServiceWorker = (): void => {
  if (process.env.NODE_ENV !== 'production') return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    const basePath = process.env.PUBLIC_URL || '';
    const swUrl = `${basePath}/sw.js`;
    navigator.serviceWorker.register(swUrl).catch((error) => {
      console.warn('Service worker registration skipped:', error);
    });
  });
};

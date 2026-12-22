import { SessionKind } from './timerUtils';

const DESKTOP_NOTIFICATIONS_KEY = 'pomodoro_desktop_notifications';

export const isNotificationSupported = (): boolean =>
  typeof window !== 'undefined' && 'Notification' in window;

export const getNotificationPermission = (): NotificationPermission | 'unsupported' => {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
};

export const getDesktopNotificationsEnabled = (): boolean => {
  if (!isNotificationSupported()) return false;
  if (Notification.permission === 'denied') return false;
  try {
    return localStorage.getItem(DESKTOP_NOTIFICATIONS_KEY) === 'true' && Notification.permission === 'granted';
  } catch {
    return false;
  }
};

export const setDesktopNotificationsEnabled = async (enabled: boolean): Promise<boolean> => {
  if (!enabled) {
    try {
      localStorage.setItem(DESKTOP_NOTIFICATIONS_KEY, 'false');
    } catch {}
    return false;
  }

  if (!isNotificationSupported()) return false;

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = 'denied';
    }
  }

  const granted = permission === 'granted';
  try {
    localStorage.setItem(DESKTOP_NOTIFICATIONS_KEY, String(granted));
  } catch {}
  return granted;
};

export const sendSessionCompleteNotification = (
  kind: SessionKind,
  durationSeconds: number,
  activeTaskText?: string
): void => {
  if (!getDesktopNotificationsEnabled()) return;

  const mins = Math.max(1, Math.round(durationSeconds / 60));
  const title = kind === 'break' ? 'Break Complete! ☕' : 'Focus Session Complete! ☕';
  let body: string;

  if (kind === 'break') {
    body = `Your ${mins}-minute break is over. Ready to dive back in?`;
  } else if (activeTaskText) {
    body = `Completed ${mins} min on "${activeTaskText}". Time for a short break!`;
  } else {
    body = `You focused for ${mins} min. Time for a short break!`;
  }

  try {
    const notification = new Notification(title, {
      body,
      tag: 'caffeination-session-complete',
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch (err) {
    console.warn('Failed to display desktop notification:', err);
  }
};

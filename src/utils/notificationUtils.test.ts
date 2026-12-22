import {
  getDesktopNotificationsEnabled,
  sendSessionCompleteNotification,
  setDesktopNotificationsEnabled,
} from './notificationUtils';

describe('notificationUtils', () => {
  const originalNotification = (window as any).Notification;

  afterEach(() => {
    localStorage.clear();
    if (originalNotification === undefined) {
      delete (window as any).Notification;
    } else {
      (window as any).Notification = originalNotification;
    }
    jest.restoreAllMocks();
  });

  it('requests permission and enables desktop notifications when granted', async () => {
    const requestPermission = jest.fn().mockResolvedValue('granted');
    const NotificationMock: any = jest.fn();
    NotificationMock.permission = 'default';
    NotificationMock.requestPermission = requestPermission;
    (window as any).Notification = NotificationMock;

    const enabled = await setDesktopNotificationsEnabled(true);
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(enabled).toBe(true);

    NotificationMock.permission = 'granted';
    expect(getDesktopNotificationsEnabled()).toBe(true);
  });

  it('sends a formatted notification when focus session completes and notifications are enabled', async () => {
    const NotificationMock: any = jest.fn().mockImplementation(() => ({
      close: jest.fn(),
    }));
    NotificationMock.permission = 'granted';
    NotificationMock.requestPermission = jest.fn().mockResolvedValue('granted');
    (window as any).Notification = NotificationMock;

    await setDesktopNotificationsEnabled(true);
    sendSessionCompleteNotification('focus', 1500, 'Write tests');

    expect(NotificationMock).toHaveBeenCalledWith(
      'Focus Session Complete! ☕',
      expect.objectContaining({
        body: expect.stringContaining('Write tests'),
      })
    );
  });

  it('does not send notification when disabled', () => {
    const NotificationMock: any = jest.fn();
    NotificationMock.permission = 'granted';
    (window as any).Notification = NotificationMock;

    sendSessionCompleteNotification('break', 300);
    expect(NotificationMock).not.toHaveBeenCalled();
  });
});

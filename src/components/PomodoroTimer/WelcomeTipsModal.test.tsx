import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  markWelcomeTipsSeen,
  shouldShowWelcomeTips,
  WELCOME_TIPS_COOKIE_NAME,
  WELCOME_TIPS_STORAGE_KEY,
  WelcomeTipsModal,
} from './WelcomeTipsModal';

const clearAllCookies = () => {
  document.cookie.split(';').forEach((cookie) => {
    const eqPos = cookie.indexOf('=');
    const name = (eqPos > -1 ? cookie.slice(0, eqPos) : cookie).trim();
    if (name) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  });
};

describe('WelcomeTipsModal first-visit detection', () => {
  beforeEach(() => {
    localStorage.clear();
    clearAllCookies();
  });

  it('returns true when neither cookies nor localStorage data exist', () => {
    expect(shouldShowWelcomeTips()).toBe(true);
  });

  it('returns true when only internal boot and passive telemetry keys exist', () => {
    localStorage.setItem('pomodoro_indexeddb_migrated_v1', '1');
    localStorage.setItem('pomodoro_first_visit_date_v1', '2026-12-24');
    localStorage.setItem('pomodoro_anon_visitor_id', 'v_test');
    localStorage.setItem('pomodoro_soft_launch_metrics_v1', '{}');
    localStorage.setItem('firebase:host:sage-scion-bm2sj.firebaseapp.com', '1');
    expect(shouldShowWelcomeTips()).toBe(true);
  });

  it('returns false when cached localStorage data already exists', () => {
    localStorage.setItem('pomodoro_custom_time', '1500');
    expect(shouldShowWelcomeTips()).toBe(false);
  });

  it('returns false when cookies already exist', () => {
    document.cookie = 'returning_visitor=1; path=/';
    expect(shouldShowWelcomeTips()).toBe(false);
  });

  it('persists seen state in localStorage and cookies when dismissed', () => {
    markWelcomeTipsSeen();
    expect(localStorage.getItem(WELCOME_TIPS_STORAGE_KEY)).toBe('1');
    expect(document.cookie).toContain(`${WELCOME_TIPS_COOKIE_NAME}=1`);
    expect(shouldShowWelcomeTips()).toBe(false);
  });
});

describe('WelcomeTipsModal UI', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    clearAllCookies();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('renders tips and marks seen when clicking Start Focusing', () => {
    const onClose = jest.fn();
    act(() => {
      root.render(<WelcomeTipsModal isOpen={true} onClose={onClose} />);
    });

    expect(container.textContent).toContain('Welcome to Caffeination');
    expect(container.textContent).toContain('Pick a Focus Block');
    expect(container.textContent).toContain('Free Cloud Sync');

    const startBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Start Focusing')
    );
    expect(startBtn).toBeTruthy();

    act(() => {
      startBtn!.click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(WELCOME_TIPS_STORAGE_KEY)).toBe('1');
  });

  it('opens sign-in flow and closes tips modal when clicking Sign in CTA', () => {
    const onClose = jest.fn();
    const onOpenSignIn = jest.fn();
    act(() => {
      root.render(
        <WelcomeTipsModal
          isOpen={true}
          onClose={onClose}
          onOpenSignIn={onOpenSignIn}
          isSignedIn={false}
        />
      );
    });

    const signInBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Sign in with Google or GitHub')
    );
    expect(signInBtn).toBeTruthy();

    act(() => {
      signInBtn!.click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenSignIn).toHaveBeenCalledTimes(1);
  });
});

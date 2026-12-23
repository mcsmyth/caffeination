import { SessionKind } from './timerUtils';

// ==================== Dynamic Live SVG Tab Favicon ====================

let originalFaviconHref: string | null = null;

const getFaviconLink = (): HTMLLinkElement | null => {
  if (typeof document === 'undefined') return null;
  let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  if (originalFaviconHref === null) {
    originalFaviconHref = link.href || '';
  }
  return link;
};

export interface LiveFaviconState {
  isActive: boolean;
  isPaused: boolean;
  isComplete: boolean;
  sessionKind: SessionKind;
  progressPercent: number;
}

/**
 * Updates the browser tab favicon with a crisp minimal progress ring during active
 * sessions so tech workers with 20+ open tabs can glance at progress immediately.
 */
export const updateLiveFavicon = (state: LiveFaviconState): void => {
  const link = getFaviconLink();
  if (!link) return;

  if (!state.isActive && !state.isComplete) {
    if (originalFaviconHref) {
      link.href = originalFaviconHref;
    }
    return;
  }

  const pct = Math.max(0, Math.min(100, Math.round(state.progressPercent)));
  const radius = 12;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  const strokeColor = state.isComplete
    ? '#34d399'
    : state.isPaused
      ? '#94a3b8'
      : state.sessionKind === 'break'
        ? '#60a5fa'
        : '#f59e0b';

  const centerMarkup = state.isComplete
    ? `<path d="M11 16.5 L14.5 20 L21.5 12.5" stroke="#34d399" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
    : state.isPaused
      ? `<rect x="12" y="11" width="3" height="10" rx="1.2" fill="#e2e8f0"/><rect x="17" y="11" width="3" height="10" rx="1.2" fill="#e2e8f0"/>`
      : `<circle cx="16" cy="16" r="4" fill="${strokeColor}"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="15" fill="#181512"/>
    <circle cx="16" cy="16" r="${radius}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="3"/>
    <circle cx="16" cy="16" r="${radius}" fill="none" stroke="${strokeColor}" stroke-width="3" stroke-linecap="round"
      stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 16 16)"/>
    ${centerMarkup}
  </svg>`;

  link.type = 'image/svg+xml';
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

// ==================== Document Picture-in-Picture Mini-Timer ====================

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

export interface MiniTimerPiPState {
  timeText: string;
  endsAtText: string;
  taskText: string;
  drinkName: string;
  sessionKind: SessionKind;
  isRunning: boolean;
  isComplete: boolean;
  progressPercent: number;
}

export interface MiniTimerPiPController {
  update: (state: MiniTimerPiPState) => void;
  close: () => void;
  isOpen: () => boolean;
}

export const isDocumentPiPSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi }).documentPictureInPicture?.requestWindow);
};

/**
 * Opens a compact, Apple HIG frosted floating mini-timer window using the browser
 * Document Picture-in-Picture API so it stays visible over VS Code, Terminal, or Figma.
 */
export const openMiniTimerPiP = async (handlers: {
  onToggleRun: () => void;
  onReset: () => void;
  onClose?: () => void;
}): Promise<MiniTimerPiPController | null> => {
  if (!isDocumentPiPSupported()) return null;
  const api = (window as unknown as { documentPictureInPicture: DocumentPictureInPictureApi })
    .documentPictureInPicture;

  let pipWin: Window;
  try {
    pipWin = await api.requestWindow({ width: 320, height: 156 });
  } catch {
    return null;
  }

  const doc = pipWin.document;
  doc.title = 'Caffeination — Mini Timer';
  doc.head.innerHTML = `<style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, sans-serif;
      background: #161310;
      color: #ffffff;
      height: 100vh;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 14px 16px;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .badge {
      font-size: 11px; font-weight: 600; color: rgba(255,255,255,0.75);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 195px;
    }
    .ends { font-size: 11px; color: rgba(251,191,36,0.9); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mid { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .time {
      font-family: "SF Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 40px; font-weight: 600; letter-spacing: -0.03em; font-variant-numeric: tabular-nums;
      line-height: 1;
    }
    .actions { display: flex; gap: 8px; }
    button {
      border: 1px solid rgba(255,255,255,0.16);
      background: rgba(255,255,255,0.1);
      color: #fff;
      width: 38px; height: 38px; border-radius: 999px;
      cursor: pointer; font-size: 14px; font-weight: 600;
      display: inline-flex; align-items: center; justify-content: center;
      transition: background 150ms ease, transform 120ms ease;
    }
    button:hover { background: rgba(255,255,255,0.2); }
    button:active { transform: scale(0.95); }
    button.primary { background: #ffffff; color: #111827; border-color: transparent; }
    button.primary:hover { background: #fef3c7; }
    .bar { width: 100%; height: 4px; border-radius: 999px; background: rgba(255,255,255,0.14); overflow: hidden; }
    .fill { height: 100%; width: 0%; background: #f59e0b; border-radius: 999px; transition: width 400ms ease; }
  </style>`;

  doc.body.innerHTML = `
    <div class="top">
      <div class="badge" id="pip-label">Focus</div>
      <div class="ends" id="pip-ends"></div>
    </div>
    <div class="mid">
      <div class="time" id="pip-time">25:00</div>
      <div class="actions">
        <button id="pip-toggle" class="primary" title="Play / Pause" aria-label="Play or pause">▶</button>
        <button id="pip-reset" title="Reset" aria-label="Reset timer">↺</button>
      </div>
    </div>
    <div class="bar"><div class="fill" id="pip-fill"></div></div>
  `;

  const labelEl = doc.getElementById('pip-label');
  const endsEl = doc.getElementById('pip-ends');
  const timeEl = doc.getElementById('pip-time');
  const toggleBtn = doc.getElementById('pip-toggle');
  const resetBtn = doc.getElementById('pip-reset');
  const fillEl = doc.getElementById('pip-fill');

  toggleBtn?.addEventListener('click', () => handlers.onToggleRun());
  resetBtn?.addEventListener('click', () => handlers.onReset());
  pipWin.addEventListener('pagehide', () => {
    handlers.onClose?.();
  });

  return {
    update: (state: MiniTimerPiPState) => {
      if (pipWin.closed) return;
      if (timeEl) timeEl.textContent = state.timeText;
      if (labelEl) {
        labelEl.textContent = state.taskText
          ? state.taskText
          : state.sessionKind === 'break'
            ? 'Break'
            : `Brewing ${state.drinkName}`;
      }
      if (endsEl) {
        endsEl.textContent = state.isComplete
          ? 'Done'
          : state.isRunning && state.endsAtText
            ? `Ends ${state.endsAtText}`
            : 'Paused';
      }
      if (toggleBtn) {
        toggleBtn.textContent = state.isRunning ? '❚❚' : '▶';
      }
      if (fillEl) {
        fillEl.style.width = `${Math.max(0, Math.min(100, state.progressPercent))}%`;
        fillEl.style.background = state.isComplete
          ? '#34d399'
          : state.sessionKind === 'break'
            ? '#60a5fa'
            : '#f59e0b';
      }
    },
    close: () => {
      if (!pipWin.closed) pipWin.close();
    },
    isOpen: () => !pipWin.closed,
  };
};

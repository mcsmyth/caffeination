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

// ==================== Document Picture-in-Picture Window ====================

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

export const isDocumentPiPSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi })
      .documentPictureInPicture?.requestWindow
  );
};

/**
 * Copies active app stylesheets (Tailwind utilities, .hig-glass, animations) into
 * the Document Picture-in-Picture window so React Portal components render identically
 * to the main Caffeination workspace.
 */
export const copyStylesToDocument = (sourceDoc: Document, targetDoc: Document): void => {
  Array.from(sourceDoc.styleSheets).forEach((sheet) => {
    try {
      const cssRules = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join('\n');
      if (cssRules) {
        const style = targetDoc.createElement('style');
        style.textContent = cssRules;
        targetDoc.head.appendChild(style);
      }
    } catch {
      if (sheet.href) {
        const link = targetDoc.createElement('link');
        link.rel = 'stylesheet';
        link.type = sheet.type || 'text/css';
        link.href = sheet.href;
        targetDoc.head.appendChild(link);
      }
    }
  });

  // PiP-specific layout & responsive rules so resizing the floating window adapts gracefully
  const pipStyle = targetDoc.createElement('style');
  pipStyle.textContent = `
    html, body, #pip-root {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      overflow: hidden;
      background: #14110f;
      color: #ffffff;
      user-select: none;
    }
    @media (max-height: 170px) {
      .pip-task-row { display: none !important; }
    }
    @media (max-height: 132px) {
      .pip-header-row { display: none !important; }
      .pip-drink-subtitle { display: none !important; }
    }
    @media (max-width: 300px) {
      .pip-extend-btn { display: none !important; }
    }
  `;
  targetDoc.head.appendChild(pipStyle);
};

/**
 * Resolves a potentially relative asset URL (such as /images/coffee-shop-1.jpg) into an
 * absolute URL so it always loads inside an about:blank Document Picture-in-Picture window.
 */
export const toAbsoluteAssetUrl = (assetPath: string): string => {
  if (!assetPath) return '';
  if (/^(https?:|data:|blob:)/i.test(assetPath)) return assetPath;
  if (typeof window === 'undefined' || !window.location?.origin) return assetPath;
  try {
    return new URL(assetPath, window.location.origin).href;
  } catch {
    return assetPath;
  }
};

/**
 * Opens a Caffeination-styled Document Picture-in-Picture window ready for a React Portal.
 */
export const openDocumentPiPWindow = async (options?: {
  width?: number;
  height?: number;
}): Promise<Window | null> => {
  if (!isDocumentPiPSupported()) return null;
  const api = (window as unknown as { documentPictureInPicture: DocumentPictureInPictureApi })
    .documentPictureInPicture;

  let pipWin: Window;
  try {
    pipWin = await api.requestWindow({
      width: options?.width ?? 360,
      height: options?.height ?? 214,
    });
  } catch {
    return null;
  }

  const targetDoc = pipWin.document;
  targetDoc.title = 'Caffeination';

  const colorScheme = targetDoc.createElement('meta');
  colorScheme.name = 'color-scheme';
  colorScheme.content = 'dark';
  targetDoc.head.appendChild(colorScheme);

  copyStylesToDocument(document, targetDoc);

  // Sync dark mode class if present on root document
  if (document.documentElement.classList.contains('dark')) {
    targetDoc.documentElement.classList.add('dark');
  }

  const root = targetDoc.createElement('div');
  root.id = 'pip-root';
  targetDoc.body.appendChild(root);

  return pipWin;
};

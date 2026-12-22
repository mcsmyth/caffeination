import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const isMac =
  typeof navigator !== 'undefined' &&
  (/Mac|iPhone|iPad|iPod/.test(navigator.platform || '') ||
    /Mac OS|iPhone|iPad/.test(navigator.userAgent || ''));

const SHORTCUTS: Array<{ keys: string[]; description: string }> = [
  { keys: [isMac ? '⌘' : 'Ctrl', 'K'], description: 'Open or close the command palette' },
  { keys: ['Space'], description: 'Start or pause timer' },
  { keys: ['R'], description: 'Reset current timer' },
  { keys: ['+'], description: 'Add 5 minutes to active session' },
  { keys: ['M'], description: 'Mute or unmute music & ambience' },
  { keys: ['N'], description: 'Skip to next lofi track' },
  { keys: ['T'], description: 'Toggle task drawer (while running)' },
  { keys: ['S'], description: 'Open or close Settings' },
  { keys: ['?'], description: 'Show or hide this shortcuts guide' },
  { keys: ['Esc'], description: 'Close active modal, palette, or panel' },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-0 z-[70] flex items-center justify-center px-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-gray-200 dark:border-gray-800"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-modal-title"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800">
            <div className="flex items-center gap-2.5">
              <Keyboard className="w-5 h-5 text-amber-500" />
              <h2
                id="shortcuts-modal-title"
                className="text-lg font-bold text-gray-900 dark:text-gray-100"
              >
                Keyboard Shortcuts
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400 transition-colors"
              aria-label="Close keyboard shortcuts"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 py-4 space-y-2.5">
            {SHORTCUTS.map((shortcut) => (
              <div
                key={shortcut.description}
                className="flex items-center justify-between gap-4 py-1"
              >
                <span className="text-sm text-gray-700 dark:text-gray-300">
                  {shortcut.description}
                </span>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {shortcut.keys.map((key) => (
                    <kbd
                      key={key}
                      className="px-2 py-1 text-xs font-mono font-semibold rounded-md bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-300 dark:border-gray-700 shadow-sm min-w-[28px] text-center"
                    >
                      {key}
                    </kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="px-6 py-3 bg-gray-50 dark:bg-gray-800/60 border-t border-gray-200 dark:border-gray-800 text-xs text-gray-500 dark:text-gray-400">
            Shortcuts pause while typing in text fields, except {isMac ? '⌘' : 'Ctrl'}+K which still opens the palette. Inside the palette, arrows and Enter run a command; with an empty search, Space starts/pauses and R resets.
          </div>
        </div>
      </div>
    </>
  );
};

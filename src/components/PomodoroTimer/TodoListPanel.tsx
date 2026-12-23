import React, { useState, useEffect } from 'react';
import { TodoList } from './TodoList';
import { List, X } from 'lucide-react';

interface TodoListPanelProps {
  isTimerRunning: boolean;
  sessionId?: number;
  isTimerActive?: boolean;
  activeTaskId?: string | null;
  onStartTask?: (taskId: string) => void;
  onClearActiveTask?: () => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  showFloatingToggle?: boolean;
  dimmed?: boolean;
}

export const TodoListPanel: React.FC<TodoListPanelProps> = ({
  isTimerRunning,
  sessionId,
  isTimerActive,
  activeTaskId,
  onStartTask,
  onClearActiveTask,
  isOpen: controlledOpen,
  onOpenChange,
  showFloatingToggle,
  dimmed = false,
}) => {
  const [internalOpen, setInternalOpen] = useState<boolean>(false);
  const [reloadTrigger, setReloadTrigger] = useState<number>(0);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const shouldShowToggle = showFloatingToggle ?? isTimerRunning;

  // Refresh data when panel opens or timer starts
  useEffect(() => {
    if (isTimerRunning || isOpen) {
      setReloadTrigger((prev) => prev + 1);
    }
  }, [isTimerRunning, isOpen]);

  const setOpenState = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };

  const togglePanel = () => {
    setOpenState(!isOpen);
  };

  return (
    <>
      {/* Subtle 44pt floating toggle button — shown in running mode, participates in HUD auto-fade */}
      {shouldShowToggle && (
        <button
          type="button"
          onClick={togglePanel}
          className={`fixed top-4 left-4 z-30 flex items-center justify-center w-11 h-11 rounded-full hig-glass-interactive text-white/90 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/75 ${
            dimmed && !isOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          aria-label={isOpen ? 'Close tasks drawer' : 'Open tasks drawer'}
          title="Tasks (T)"
        >
          {isOpen ? <X className="w-4 h-4" /> : <List className="w-4 h-4" />}
        </button>
      )}

      {/* Backdrop - closes panel on click */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setOpenState(false)}
          aria-hidden="true"
        />
      )}

      {/* Minimal Espresso Smoked-Glass Slide-Over Task Drawer */}
      <div
        className={`fixed top-0 left-0 h-full z-50 bg-[#171310]/92 backdrop-blur-xl border-r border-white/15 shadow-2xl w-full sm:w-[400px] max-w-[92vw] transform transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        } overflow-y-auto`}
        aria-hidden={!isOpen}
      >
        <div className="p-6">
          <div className="flex justify-end mb-2">
            <button
              type="button"
              onClick={() => setOpenState(false)}
              className="p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-amber-400/70"
              aria-label="Close tasks drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <TodoList
            key={`todo-list-panel-${reloadTrigger}`}
            isTimerRunning={isTimerRunning}
            sessionId={sessionId}
            isTimerActive={isTimerActive}
            activeTaskId={activeTaskId}
            onStartTask={(taskId) => {
              setOpenState(false);
              onStartTask?.(taskId);
            }}
            onClearActiveTask={onClearActiveTask}
          />
        </div>
      </div>
    </>
  );
};

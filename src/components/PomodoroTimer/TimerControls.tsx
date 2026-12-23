import React from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { MusicPlayer } from './MusicPlayer';

interface TimerControlsProps {
  isRunning: boolean;
  isComplete: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  overlay?: boolean;
  sessionId?: number; // For MusicPlayer
}

export const TimerControls: React.FC<TimerControlsProps> = ({
  isRunning,
  isComplete,
  onStart,
  onPause,
  onReset,
  overlay = false,
  sessionId = 0,
}) => {
  if (overlay) {
    // Minimal floating controls: luminous primary Play/Pause + smoked-glass secondary actions
    return (
      <div className="flex justify-center items-center gap-3">
        {!isRunning ? (
          <button
            type="button"
            onClick={onStart}
            className="flex items-center justify-center w-14 h-14 rounded-full bg-white hover:bg-amber-50 text-gray-900 transition-all duration-200 shadow-xl hover:scale-105 focus:outline-none focus:ring-2 focus:ring-amber-400/80"
            aria-label="Start timer"
            title="Start (Space)"
          >
            <Play size={22} className="ml-0.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onPause}
            className="flex items-center justify-center w-14 h-14 rounded-full bg-white hover:bg-amber-50 text-gray-900 transition-all duration-200 shadow-xl hover:scale-105 focus:outline-none focus:ring-2 focus:ring-amber-400/80"
            aria-label="Pause timer"
            title="Pause (Space)"
          >
            <Pause size={22} className="fill-current" />
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="flex items-center justify-center w-12 h-12 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/15 text-white/90 hover:text-white transition-all duration-200 shadow-lg hover:scale-105 focus:outline-none focus:ring-2 focus:ring-amber-400/70"
          aria-label="Reset timer"
          title="Reset (R)"
        >
          <RotateCcw size={19} />
        </button>
        {/* Music Player controls - compact mode */}
        <MusicPlayer isRunning={isRunning} sessionId={sessionId} compact={true} />
      </div>
    );
  }

  // Standard button style for non-overlay mode
  return (
    <div className="flex justify-center gap-4 mt-6">
      {!isRunning ? (
        <button
          onClick={onStart}
          className="flex items-center gap-2 px-6 py-3 bg-green-500 hover:bg-green-600 text-white font-semibold rounded-lg shadow-lg transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Start timer"
        >
          <Play size={20} />
          Start
        </button>
      ) : (
        <button
          onClick={onPause}
          className="flex items-center gap-2 px-6 py-3 bg-yellow-500 hover:bg-yellow-600 text-white font-semibold rounded-lg shadow-lg transition-colors duration-200"
          aria-label="Pause timer"
        >
          <Pause size={20} />
          Pause
        </button>
      )}
      <button
        onClick={onReset}
        className="flex items-center gap-2 px-6 py-3 bg-gray-500 hover:bg-gray-600 text-white font-semibold rounded-lg shadow-lg transition-colors duration-200"
        aria-label="Reset timer"
      >
        <RotateCcw size={20} />
        Reset
      </button>
    </div>
  );
};


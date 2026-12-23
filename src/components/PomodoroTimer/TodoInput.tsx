import React, { useState, KeyboardEvent } from 'react';
import { Plus } from 'lucide-react';
import { parseTaskQuickInput } from '../../utils/taskTextUtils';

interface TodoInputProps {
  onAddTodo: (text: string, timeEstimateMinutes?: number) => void;
  disabled?: boolean;
}

const MAX_TODO_LENGTH = 200;

const ESTIMATE_CHIPS: Array<{ value: number; label: string }> = [
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
  { value: 45, label: '45m' },
  { value: 60, label: '1h' },
  { value: 90, label: '1h 30m' },
  { value: 120, label: '2h' },
  { value: 180, label: '3h' },
  { value: 240, label: '4h' },
];

export const TodoInput: React.FC<TodoInputProps> = ({ onAddTodo, disabled = false }) => {
  const [inputValue, setInputValue] = useState<string>('');
  const [estimate, setEstimate] = useState<number>(0);

  const handleSubmit = () => {
    const trimmed = inputValue.trim();
    if (trimmed.length === 0) return;

    const parsed = estimate > 0 ? { text: trimmed, estimateMinutes: estimate } : parseTaskQuickInput(trimmed);
    const text =
      parsed.text.length > MAX_TODO_LENGTH ? parsed.text.substring(0, MAX_TODO_LENGTH) : parsed.text;
    if (!text) return;
    onAddTodo(text, parsed.estimateMinutes);

    setInputValue('');
    setEstimate(0);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !disabled) {
      handleSubmit();
    }
  };

  const handleChipClick = (value: number) => {
    setEstimate((current) => (current === value ? 0 : value));
  };

  const isDisabled = disabled || inputValue.trim().length === 0;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Add task (e.g. Review PR #412 30m #pr)..."
          disabled={disabled}
          maxLength={MAX_TODO_LENGTH}
          className="flex-1 min-w-0 px-3.5 py-2.5 border border-white/25 rounded-xl
                     bg-white/95 dark:bg-gray-800/90 backdrop-blur-sm
                     text-sm text-gray-900 dark:text-gray-100
                     focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent
                     disabled:opacity-50 disabled:cursor-not-allowed
                     placeholder-gray-500 dark:placeholder-gray-400 shadow-lg"
          aria-label="Add a new task"
        />

        <button
          onClick={handleSubmit}
          disabled={isDisabled}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed
                     text-white rounded-lg shadow-lg backdrop-blur-sm
                     focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
                     transition-colors duration-200
                     flex items-center gap-2"
          aria-label="Add task"
        >
          <Plus className="w-5 h-5" />
          <span className="hidden sm:inline">Add</span>
        </button>
      </div>

      {/* Time estimate chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-white/80 mr-1 drop-shadow" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}>
          Estimate:
        </span>
        {ESTIMATE_CHIPS.map((chip) => {
          const selected = estimate === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => handleChipClick(chip.value)}
              disabled={disabled}
              aria-pressed={selected}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed ${
                selected
                  ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                  : 'bg-white/15 border-white/30 text-white hover:bg-white/25 backdrop-blur-sm'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
        {estimate > 0 && (
          <button
            type="button"
            onClick={() => setEstimate(0)}
            className="px-2 py-1 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/15 transition-colors"
            aria-label="Clear estimate"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};

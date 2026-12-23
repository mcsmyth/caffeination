import React, { useState, useRef, useEffect } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { TodoItem as TodoItemType, formatTimeSpent, formatMinutes } from '../../utils/todoUtils';
import {
  X,
  Clock,
  GripVertical,
  Play,
  CircleDot,
  Hourglass,
  Circle,
  CheckCircle2,
  Pencil,
  Check,
  ExternalLink,
} from 'lucide-react';
import { getTaskNote, tokenizeTaskText } from '../../utils/taskTextUtils';

const MAX_TODO_LENGTH = 200;

const EDIT_ESTIMATE_CHIPS: Array<{ value: number; label: string }> = [
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
  { value: 45, label: '45m' },
  { value: 60, label: '1h' },
  { value: 90, label: '1h 30m' },
  { value: 120, label: '2h' },
  { value: 180, label: '3h' },
  { value: 240, label: '4h' },
];

interface TodoItemProps {
  todo: TodoItemType;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit?: (id: string, text: string, timeEstimateMinutes?: number) => void;
  onStart?: (id: string) => void;
  onClearActiveTask?: () => void;
  isActiveTask?: boolean;
  isDraggable?: boolean;
  onTagClick?: (tag: string) => void;
}

export const TodoItem: React.FC<TodoItemProps> = ({
  todo,
  onToggle,
  onDelete,
  onEdit,
  onStart,
  onClearActiveTask,
  isActiveTask = false,
  isDraggable = true,
  onTagClick,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(todo.text);
  const [draftEstimate, setDraftEstimate] = useState<number>(todo.timeEstimateMinutes ?? 0);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: todo.id,
    disabled: !isDraggable || isEditing,
  });

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const handleToggle = () => onToggle(todo.id);
  const handleDelete = () => onDelete(todo.id);
  const handleStart = () => onStart?.(todo.id);

  const startEditing = () => {
    if (!onEdit || todo.completed) return;
    setDraftText(todo.text);
    setDraftEstimate(todo.timeEstimateMinutes ?? 0);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setDraftText(todo.text);
    setDraftEstimate(todo.timeEstimateMinutes ?? 0);
  };

  const saveEditing = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      cancelEditing();
      return;
    }
    const clamped =
      trimmed.length > MAX_TODO_LENGTH ? trimmed.substring(0, MAX_TODO_LENGTH) : trimmed;
    onEdit?.(todo.id, clamped, draftEstimate > 0 ? draftEstimate : undefined);
    setIsEditing(false);
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveEditing();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEditing();
    }
  };

  const estimateMin = todo.timeEstimateMinutes ?? 0;
  const accumulatedMin = todo.minutesAccumulated ?? 0;
  const showTimeBadge = !todo.completed && (estimateMin > 0 || accumulatedMin > 0);
  const overEstimate = estimateMin > 0 && accumulatedMin >= estimateMin;
  const showStartButton = !todo.completed && onStart;
  const showEditButton = !todo.completed && onEdit;

  if (isEditing) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="p-3 rounded-lg bg-blue-50/90 dark:bg-gray-800 ring-2 ring-blue-500/60 space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={handleEditKeyDown}
            maxLength={MAX_TODO_LENGTH}
            className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-md border border-blue-300 dark:border-blue-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Edit task description"
          />
          <button
            type="button"
            onClick={saveEditing}
            disabled={draftText.trim().length === 0}
            className="p-1.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white transition-colors"
            aria-label="Save task changes"
            title="Save (Enter)"
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={cancelEditing}
            className="p-1.5 rounded-md bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 transition-colors"
            aria-label="Cancel editing"
            title="Cancel (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-gray-500 dark:text-gray-400 mr-0.5">Estimate:</span>
          {EDIT_ESTIMATE_CHIPS.map((chip) => {
            const selected = draftEstimate === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => setDraftEstimate((cur) => (cur === chip.value ? 0 : chip.value))}
                aria-pressed={selected}
                className={`px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
                  selected
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-blue-400'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {draftEstimate > 0 && (
            <button
              type="button"
              onClick={() => setDraftEstimate(0)}
              className="px-2 py-0.5 rounded-full text-xs text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-3 p-3 rounded-lg transition-colors duration-200 ${
        isActiveTask
          ? 'bg-blue-50 dark:bg-blue-900/30 ring-1 ring-inset ring-blue-400/40'
          : 'hover:bg-gray-100 dark:hover:bg-gray-700/50'
      } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
    >
      {/* Drag Handle */}
      {isDraggable && (
        <div
          {...attributes}
          {...listeners}
          className="flex-shrink-0 cursor-grab active:cursor-grabbing touch-none p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded opacity-0 group-hover:opacity-100 transition-opacity"
          aria-label="Drag to reorder"
        >
          <GripVertical className="w-4 h-4 text-gray-400 dark:text-gray-500" />
        </div>
      )}

      {/* Toggle (circular check) */}
      <button
        type="button"
        onClick={handleToggle}
        className="flex-shrink-0 p-0.5 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 focus:ring-offset-transparent transition-transform duration-150 hover:scale-110 active:scale-95"
        aria-label={`Mark "${todo.text}" as ${todo.completed ? 'incomplete' : 'complete'}`}
        aria-pressed={todo.completed}
      >
        {todo.completed ? (
          <CheckCircle2
            className="w-5 h-5 text-amber-500 dark:text-amber-400"
            fill="currentColor"
            stroke="white"
            strokeWidth={2.5}
          />
        ) : (
          <Circle
            className="w-5 h-5 text-gray-400 dark:text-gray-500 hover:text-amber-500 dark:hover:text-amber-400 transition-colors"
            strokeWidth={2}
          />
        )}
      </button>

      {/* Task Text + Clickable URLs + #Tags + Optional Context Note */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`flex-1 cursor-pointer select-none text-sm leading-snug break-words transition-all duration-200 ${
              todo.completed
                ? 'line-through text-gray-500 dark:text-gray-400'
                : 'text-gray-800 dark:text-gray-200'
            }`}
            onClick={handleToggle}
            onDoubleClick={(e) => {
              if (showEditButton) {
                e.stopPropagation();
                startEditing();
              }
            }}
            title={showEditButton ? 'Click to toggle, double-click to edit' : todo.text}
          >
            {tokenizeTaskText(todo.text).map((tok, idx) => {
              if (tok.type === 'url') {
                return (
                  <a
                    key={idx}
                    href={tok.value}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 hover:underline text-xs font-medium align-baseline"
                    title={tok.value}
                  >
                    <span>{tok.label}</span>
                    <ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
                  </a>
                );
              }
              if (tok.type === 'tag') {
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTagClick?.(tok.tag);
                    }}
                    className="inline-flex items-center mx-0.5 px-1.5 py-0.5 rounded-full bg-amber-100/90 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/70 text-[11px] font-semibold align-baseline transition-colors"
                    title={`Filter by ${tok.tag}`}
                  >
                    {tok.value}
                  </button>
                );
              }
              return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
            })}
          </div>

          {/* Active task indicator */}
          {isActiveTask &&
            (onClearActiveTask ? (
              <button
                type="button"
                onClick={onClearActiveTask}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-100/80 dark:bg-blue-900/50 hover:bg-blue-200 dark:hover:bg-blue-800/70 transition-colors flex-shrink-0"
                title="Stop focusing on this task"
                aria-label={`Unpin "${todo.text}" as active task`}
              >
                <CircleDot className="w-3 h-3 animate-pulse" />
                <span>active</span>
                <X className="w-3 h-3 opacity-70" />
              </button>
            ) : (
              <span className="flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-300 flex-shrink-0">
                <CircleDot className="w-3 h-3 animate-pulse" />
                active
              </span>
            ))}

          {/* Time-tracking badge */}
          {showTimeBadge && (
            <span
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium tabular-nums flex-shrink-0 ${
                overEstimate
                  ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                  : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
              }`}
              title={
                estimateMin > 0
                  ? `${formatMinutes(accumulatedMin)} of ${formatMinutes(estimateMin)} estimated`
                  : `${formatMinutes(accumulatedMin)} focused so far`
              }
            >
              <Hourglass className="w-3 h-3" />
              {formatMinutes(accumulatedMin)}
              {estimateMin > 0 && ` / ${formatMinutes(estimateMin)}`}
            </span>
          )}

          {/* Time Spent Badge (for completed tasks) */}
          {todo.completed && todo.timeSpent !== undefined && todo.timeSpent > 0 && (
            <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs font-medium flex-shrink-0">
              <Clock className="w-3 h-3" />
              {formatTimeSpent(todo.timeSpent)}
            </span>
          )}
        </div>

        {/* Optional "Where I left off" context note */}
        {!todo.completed && getTaskNote(todo.id) && (
          <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80 truncate mt-0.5">
            Next: {getTaskNote(todo.id)}
          </p>
        )}
      </div>

      {/* Edit button */}
      {showEditButton && (
        <button
          type="button"
          onClick={startEditing}
          className="opacity-0 group-hover:opacity-100 p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-all duration-200 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label={`Edit "${todo.text}"`}
          title="Edit task & estimate"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Start button */}
      {showStartButton && (
        <button
          onClick={handleStart}
          className={`p-1.5 rounded transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            isActiveTask
              ? 'bg-blue-500 text-white hover:bg-blue-600'
              : 'opacity-0 group-hover:opacity-100 bg-gray-100 hover:bg-blue-100 dark:bg-gray-700 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400'
          }`}
          aria-label={`Start timer for "${todo.text}"`}
          title="Start timer for this task"
        >
          <Play className="w-3.5 h-3.5" fill="currentColor" />
        </button>
      )}

      {/* Delete Button */}
      <button
        onClick={handleDelete}
        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30 transition-all duration-200 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-red-500"
        aria-label={`Delete "${todo.text}"`}
      >
        <X className="w-4 h-4 text-red-600 dark:text-red-400" />
      </button>
    </div>
  );
};

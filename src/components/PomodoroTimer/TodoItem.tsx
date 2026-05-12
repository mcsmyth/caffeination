import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { TodoItem as TodoItemType, formatTimeSpent, formatMinutes } from '../../utils/todoUtils';
import { X, Clock, GripVertical, Play, CircleDot, Hourglass, Circle, CheckCircle2 } from 'lucide-react';

interface TodoItemProps {
  todo: TodoItemType;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onStart?: (id: string) => void;
  isActiveTask?: boolean;
  isDraggable?: boolean;
}

export const TodoItem: React.FC<TodoItemProps> = ({
  todo,
  onToggle,
  onDelete,
  onStart,
  isActiveTask = false,
  isDraggable = true,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: todo.id,
    disabled: !isDraggable,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const handleToggle = () => onToggle(todo.id);
  const handleDelete = () => onDelete(todo.id);
  const handleStart = () => onStart?.(todo.id);

  const estimateMin = todo.timeEstimateMinutes ?? 0;
  const accumulatedMin = todo.minutesAccumulated ?? 0;
  const showTimeBadge = !todo.completed && (estimateMin > 0 || accumulatedMin > 0);
  const overEstimate = estimateMin > 0 && accumulatedMin >= estimateMin;
  const showStartButton = !todo.completed && onStart;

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

      {/* Task Text */}
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <label
          className={`flex-1 cursor-pointer select-none truncate transition-all duration-200 ${
            todo.completed
              ? 'line-through text-gray-500 dark:text-gray-400'
              : 'text-gray-800 dark:text-gray-200'
          }`}
          onClick={handleToggle}
        >
          {todo.text}
        </label>

        {/* Active task indicator */}
        {isActiveTask && (
          <span className="flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-300">
            <CircleDot className="w-3 h-3 animate-pulse" />
            active
          </span>
        )}

        {/* Time-tracking badge */}
        {showTimeBadge && (
          <span
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium tabular-nums ${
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
          <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs font-medium">
            <Clock className="w-3 h-3" />
            {formatTimeSpent(todo.timeSpent)}
          </span>
        )}
      </div>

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

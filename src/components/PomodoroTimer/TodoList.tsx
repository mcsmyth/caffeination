import React, { useState, useEffect, useRef } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  pointerWithin,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  DragEndEvent,
  DragStartEvent,
  CollisionDetection,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  TodoItem,
  loadTodos,
  saveTodos,
  createTodo,
  reorderTodos,
  formatMinutes,
} from '../../utils/todoUtils';
import { extractTaskTags, formatEndsAtTime } from '../../utils/taskTextUtils';
import { trackFeatureUsage } from '../../utils/metricsUtils';
import {
  formatGitHubItemAsTodoText,
  GitHubTaskItem,
  isGitHubItemInTodos,
} from '../../utils/githubTasksUtils';
import { useAuth } from '../../contexts/AuthContext';
import { TodoInput } from './TodoInput';
import { TodoItem as TodoItemComponent } from './TodoItem';
import {
  GITHUB_DRAG_PREFIX,
  GitHubMark,
  GitHubTaskCardPreview,
  GitHubTasksSection,
} from './GitHubTasksSection';
import { CheckSquare, ChevronDown, ChevronRight, Trash2 } from 'lucide-react';

const TODO_DROPZONE_ID = 'todo-list-dropzone';

const TodoDropZone: React.FC<{
  isGitHubDragging: boolean;
  children: React.ReactNode;
}> = ({ isGitHubDragging, children }) => {
  const { setNodeRef, isOver } = useDroppable({
    id: TODO_DROPZONE_ID,
  });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl transition-all duration-150 ${
        isGitHubDragging
          ? isOver
            ? 'ring-2 ring-amber-400 bg-amber-500/15'
            : 'ring-2 ring-dashed ring-amber-400/50 bg-amber-500/[0.06]'
          : ''
      }`}
    >
      {isGitHubDragging && (
        <div
          className={`px-3 py-1.5 text-center text-[11px] font-medium rounded-t-xl transition-colors ${
            isOver ? 'text-amber-200 bg-amber-500/25' : 'text-amber-300/80'
          }`}
        >
          {isOver ? 'Release to add to your tasks' : 'Drop here to add to your tasks'}
        </div>
      )}
      {children}
    </div>
  );
};

interface TodoListProps {
  isTimerRunning?: boolean;
  sessionId?: number;
  isTimerActive?: boolean; // Whether timer is running (not paused)
  activeTaskId?: string | null;
  onStartTask?: (taskId: string) => void;
  onClearActiveTask?: () => void;
}

export const TodoList: React.FC<TodoListProps> = ({
  isTimerRunning = false,
  sessionId = 0,
  isTimerActive = false,
  activeTaskId = null,
  onStartTask,
  onClearActiveTask,
}) => {
  const { githubAccessToken } = useAuth();

  // Initialize state from localStorage immediately to ensure fresh data on mount
  const [todos, setTodos] = useState<TodoItem[]>(() => {
    try {
      return loadTodos();
    } catch {
      return [];
    }
  });
  const [sessionStartTime, setSessionStartTime] = useState<number>(Date.now());
  const [isCompletedExpanded, setIsCompletedExpanded] = useState<boolean>(true);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [isGitHubOpen, setIsGitHubOpen] = useState<boolean>(false);
  const [activeGitHubDrag, setActiveGitHubDrag] = useState<GitHubTaskItem | null>(null);

  // Use refs to track if we're updating from an event to prevent save loops
  const isUpdatingFromEvent = useRef<boolean>(false);

  // Configure drag sensors (distance constraint prevents accidental drags on button/link clicks)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const activeCollisionDetection: CollisionDetection = (args) => {
    if (String(args.active.id).startsWith(GITHUB_DRAG_PREFIX)) {
      return pointerWithin(args);
    }
    return closestCenter(args);
  };

  // Load todos from localStorage on mount and when timer starts
  const loadInitialData = () => {
    const loadedTodos = loadTodos();
    // Always update state, even if it seems the same, to ensure fresh data
    setTodos(loadedTodos);
  };

  // Load todos from localStorage on mount
  useEffect(() => {
    // Load immediately on mount
    loadInitialData();
    
    // Also reload after a delay to catch any pending saves from other instances
    // This is especially important for the panel that mounts when timer starts
    const timeoutId = setTimeout(() => {
      loadInitialData();
    }, 100);
    
    return () => {
      clearTimeout(timeoutId);
    };
  }, []);

  // Listen for custom events to sync todos across multiple TodoList instances in the same window
  useEffect(() => {
    const handleTodosUpdated = (e: CustomEvent<TodoItem[]>) => {
      if (e.detail && Array.isArray(e.detail)) {
        setTodos((prevTodos) => {
          // Compare sorted arrays to check if data actually changed
          const prevSorted = [...prevTodos].sort((a, b) => a.id.localeCompare(b.id));
          const newSorted = [...e.detail].sort((a, b) => a.id.localeCompare(b.id));
          const prevStr = JSON.stringify(prevSorted);
          const newStr = JSON.stringify(newSorted);
          
          if (prevStr !== newStr) {
            // Mark that we're updating from an event to prevent save loop
            // The flag will be reset in the save effect when it skips the save
            isUpdatingFromEvent.current = true;
            return e.detail;
          }
          return prevTodos;
        });
      }
    };

    window.addEventListener('todosUpdated', handleTodosUpdated as EventListener);
    
    return () => {
      window.removeEventListener('todosUpdated', handleTodosUpdated as EventListener);
    };
  }, []);

  // Reload todos when timer starts running (for panel that mounts when timer starts)
  useEffect(() => {
    // Reload from localStorage when timer starts running (panel opens)
    // This ensures fresh data when the panel's TodoList mounts
    if (isTimerRunning) {
      // Load immediately
      loadInitialData();
      
      // Also reload after a delay to catch any pending saves
      const timeoutId = setTimeout(() => {
        loadInitialData();
      }, 150);
      
      return () => {
        clearTimeout(timeoutId);
      };
    }
  }, [isTimerRunning]);

  // Save todos to localStorage whenever todos change (but not when updating from event)
  useEffect(() => {
    // Skip saving if we're updating from an event to prevent infinite loops
    if (isUpdatingFromEvent.current) {
      // Reset the flag after skipping the save
      setTimeout(() => {
        isUpdatingFromEvent.current = false;
      }, 0);
      return;
    }
    
    // Always save immediately, even if empty, to ensure deletions are persisted
    saveTodos(todos);
  }, [todos]);


  // Track timer session start time
  useEffect(() => {
    if (isTimerActive && sessionId > 0) {
      setSessionStartTime(Date.now());
    }
  }, [sessionId, isTimerActive]);

  const handleAddTodo = (text: string, pomodoroEstimate?: number) => {
    const newTodo = createTodo(text, pomodoroEstimate);
    setTodos((prevTodos) => [...prevTodos, newTodo]);
    trackFeatureUsage('task_add');
  };

  const handleImportGitHubItem = (item: GitHubTaskItem, insertBeforeTodoId?: string) => {
    setTodos((prevTodos) => {
      if (isGitHubItemInTodos(item, prevTodos)) {
        return prevTodos;
      }

      const newTodo = createTodo(formatGitHubItemAsTodoText(item));
      const activeSorted = prevTodos
        .filter((t) => !t.completed)
        .sort((a, b) => b.order - a.order);
      const completedItems = prevTodos.filter((t) => t.completed);

      const targetIdx = insertBeforeTodoId
        ? activeSorted.findIndex((t) => t.id === insertBeforeTodoId)
        : -1;

      const nextActive = [...activeSorted];
      if (targetIdx !== -1) {
        nextActive.splice(targetIdx, 0, newTodo);
      } else {
        nextActive.unshift(newTodo);
      }

      const now = Date.now();
      const reindexedActive = nextActive.map((t, idx) => ({
        ...t,
        order: now - idx,
      }));

      return [...reindexedActive, ...completedItems];
    });
    trackFeatureUsage('task_add');
  };

  const handleEditTodo = (id: string, text: string, timeEstimateMinutes?: number) => {
    setTodos((prevTodos) =>
      prevTodos.map((todo) =>
        todo.id === id
          ? {
              ...todo,
              text: text.trim(),
              timeEstimateMinutes:
                timeEstimateMinutes && timeEstimateMinutes > 0
                  ? timeEstimateMinutes
                  : undefined,
            }
          : todo
      )
    );
  };

  const handleClearCompleted = () => {
    setTodos((prevTodos) => prevTodos.filter((todo) => !todo.completed));
  };

  // Handle drag end for reordering todos within a completion group
  const handleDragEnd = (event: DragEndEvent, isCompleted: boolean) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    // Find the dragged todo
    const draggedTodo = todos.find((t) => t.id === active.id);
    if (!draggedTodo) return;

    // Determine which todos belong to this group (active or completed), sorted in display order
    const groupTodos = todos
      .filter((t) => t.completed === isCompleted)
      .sort((a, b) => b.order - a.order);

    const oldIndex = groupTodos.findIndex((todo) => todo.id === active.id);
    const newIndex = groupTodos.findIndex((todo) => todo.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      const reordered = reorderTodos(groupTodos, oldIndex, newIndex);

      // Update the main todos state
      setTodos((prevTodos) => {
        const updatedTodos = [...prevTodos];
        reordered.forEach((reorderedTodo) => {
          const index = updatedTodos.findIndex((t) => t.id === reorderedTodo.id);
          if (index !== -1) {
            updatedTodos[index] = reorderedTodo;
          }
        });
        return updatedTodos;
      });
    }
  };

  const handleMainDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as
      | { type?: string; item?: GitHubTaskItem }
      | undefined;
    if (data?.type === 'github-item' && data.item) {
      setActiveGitHubDrag(data.item);
    } else {
      setActiveGitHubDrag(null);
    }
  };

  const handleMainDragEnd = (event: DragEndEvent) => {
    const data = event.active.data.current as
      | { type?: string; item?: GitHubTaskItem }
      | undefined;
    setActiveGitHubDrag(null);

    if (data?.type === 'github-item' && data.item) {
      if (!event.over) return;
      const overId = String(event.over.id);
      if (overId === TODO_DROPZONE_ID) {
        handleImportGitHubItem(data.item);
      } else {
        const overTodo = todos.find((t) => t.id === overId && !t.completed);
        handleImportGitHubItem(data.item, overTodo?.id);
      }
      return;
    }

    const draggedTodo = todos.find((t) => t.id === event.active.id);
    if (!draggedTodo) return;
    handleDragEnd(event, draggedTodo.completed);
  };

  const handleToggleTodo = (id: string) => {
    const targetTodo = todos.find((t) => t.id === id);
    if (targetTodo && !targetTodo.completed) {
      trackFeatureUsage('task_complete');
    }
    setTodos((prevTodos) =>
      prevTodos.map((todo) => {
        if (todo.id === id) {
          const isCompleting = !todo.completed;
          const now = Date.now();

          // Calculate time spent if completing the task and timer is active
          let timeSpent = todo.timeSpent;
          if (isCompleting && isTimerActive && sessionId > 0) {
            const sessionDuration = Math.floor((now - sessionStartTime) / 1000);
            timeSpent = sessionDuration;
          }

          return {
            ...todo,
            completed: isCompleting,
            completedAt: isCompleting ? now : undefined,
            sessionId: isCompleting && isTimerActive ? sessionId : undefined,
            timeSpent: isCompleting ? timeSpent : undefined,
          };
        }
        return todo;
      })
    );
  };

  const handleDeleteTodo = (id: string) => {
    setTodos((prevTodos) => prevTodos.filter((todo) => todo.id !== id));
  };

  // Helper to separate active and completed todos
  const separateTodos = (todoList: TodoItem[]) => {
    const active = todoList.filter(t => !t.completed).sort((a, b) => b.order - a.order);
    const completed = todoList.filter(t => t.completed).sort((a, b) => b.order - a.order);
    return { active, completed };
  };

  const { active: allActiveTodos, completed: completedTodos } = separateTodos(todos);

  // Extract unique #tags across active tasks so filter strip only appears when tags are used
  const availableTags = Array.from(
    new Set(allActiveTodos.flatMap((t) => extractTaskTags(t.text)))
  );
  const effectiveTag = selectedTag && availableTags.includes(selectedTag) ? selectedTag : null;
  const activeTodos = effectiveTag
    ? allActiveTodos.filter((t) => extractTaskTags(t.text).includes(effectiveTag))
    : allActiveTodos;

  const totalActiveCount = allActiveTodos.length;

  const remainingEstimateMinutes = activeTodos.reduce((sum, t) => {
    if (!t.timeEstimateMinutes) return sum;
    return sum + Math.max(0, t.timeEstimateMinutes - (t.minutesAccumulated ?? 0));
  }, 0);
  const estDoneLabel =
    remainingEstimateMinutes > 0 ? formatEndsAtTime(remainingEstimateMinutes * 60) : '';

  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-amber-400 drop-shadow-md" />
          <h2 className="text-lg font-semibold text-white tracking-tight">
            Tasks
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setIsGitHubOpen((prev) => !prev)}
          aria-expanded={isGitHubOpen}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
            isGitHubOpen
              ? 'bg-white text-gray-900 border-white'
              : 'bg-white/10 text-white/85 border-white/15 hover:bg-white/20 hover:text-white'
          }`}
          title="Pull open GitHub issues & PRs into your tasks"
        >
          <GitHubMark className="w-3.5 h-3.5" />
          <span>GitHub</span>
          {githubAccessToken && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-400"
              aria-label="GitHub connected"
            />
          )}
        </button>

        {todos.length > 0 && (
          <span className="ml-auto text-xs text-white/75 tabular-nums">
            {totalActiveCount} active
            {remainingEstimateMinutes > 0 &&
              ` · ${formatMinutes(remainingEstimateMinutes)} left${estDoneLabel ? ` (done ~${estDoneLabel})` : ''}`}
          </span>
        )}
      </div>

      {/* Shared DndContext enables dragging GitHub issues/PRs directly into the Tasks list */}
      <DndContext
        sensors={sensors}
        collisionDetection={activeCollisionDetection}
        onDragStart={handleMainDragStart}
        onDragCancel={() => setActiveGitHubDrag(null)}
        onDragEnd={handleMainDragEnd}
      >
        {/* Collapsible GitHub Open Issues & PRs Inbox */}
        {isGitHubOpen && (
          <GitHubTasksSection
            todos={todos}
            onImportItem={(item) => handleImportGitHubItem(item)}
          />
        )}

        {/* Todo Input */}
        <div className="mb-3">
          <TodoInput
            onAddTodo={handleAddTodo}
            disabled={false}
          />
        </div>

        {/* Lightweight #tag filter bar — only appears when active tasks use #tags */}
        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mb-3" role="group" aria-label="Filter tasks by tag">
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                effectiveTag === null
                  ? 'bg-amber-500 text-white'
                  : 'bg-white/10 text-white/75 hover:bg-white/20 hover:text-white'
              }`}
            >
              All ({totalActiveCount})
            </button>
            {availableTags.map((tag) => {
              const active = effectiveTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(active ? null : tag)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-amber-500 text-white'
                      : 'bg-white/10 text-white/75 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        {/* Todo List (Droppable target for GitHub issues & PRs) */}
        <TodoDropZone isGitHubDragging={Boolean(activeGitHubDrag)}>
          {todos.length === 0 ? (
            <div className="text-center py-8 text-white/75 text-sm">
              <CheckSquare className="w-10 h-10 mx-auto mb-2 opacity-60" />
              <p>
                {activeGitHubDrag
                  ? 'Drop to add this GitHub item to your tasks'
                  : 'No tasks yet. Add one above, press Q, or drag a GitHub issue/PR here.'}
              </p>
            </div>
          ) : (
            <div className="border border-white/15 rounded-xl bg-white/95 dark:bg-[#1c1c1e]/95 backdrop-blur-sm shadow-lg">
              <div className="p-3 space-y-3">
                {/* Active Tasks */}
                {activeTodos.length > 0 && (
                  <SortableContext
                    items={activeTodos.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="max-h-72 md:max-h-80 overflow-y-auto space-y-1">
                      {activeTodos.map((todo) => (
                        <TodoItemComponent
                          key={todo.id}
                          todo={todo}
                          onToggle={handleToggleTodo}
                          onDelete={handleDeleteTodo}
                          onEdit={handleEditTodo}
                          onStart={onStartTask}
                          onClearActiveTask={onClearActiveTask}
                          isActiveTask={activeTaskId === todo.id}
                          onTagClick={(tag) => setSelectedTag((cur) => (cur === tag ? null : tag))}
                        />
                      ))}
                    </div>
                  </SortableContext>
                )}

                {/* Completed Tasks (collapsible + clear completed) */}
                {completedTodos.length > 0 && (
                  <div className={activeTodos.length > 0 ? 'pt-2 border-t border-gray-200 dark:border-gray-700' : ''}>
                    <div className="flex items-center justify-between px-1 mb-1">
                      <button
                        type="button"
                        onClick={() => setIsCompletedExpanded((prev) => !prev)}
                        className="flex items-center gap-1 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition-colors"
                        aria-expanded={isCompletedExpanded}
                      >
                        {isCompletedExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                        <span>Completed ({completedTodos.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleClearCompleted}
                        className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-red-600 dark:text-gray-400 dark:hover:text-red-400 transition-colors"
                        aria-label="Clear completed tasks"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear completed</span>
                      </button>
                    </div>

                    {isCompletedExpanded && (
                      <SortableContext
                        items={completedTodos.map((t) => t.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="max-h-48 overflow-y-auto space-y-1">
                          {completedTodos.map((todo) => (
                            <TodoItemComponent
                              key={todo.id}
                              todo={todo}
                              onToggle={handleToggleTodo}
                              onDelete={handleDeleteTodo}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </TodoDropZone>

        <DragOverlay dropAnimation={null}>
          {activeGitHubDrag ? <GitHubTaskCardPreview item={activeGitHubDrag} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
};

import {
  getCachedTodos,
  getCachedProjects,
  replaceTodos,
  replaceProjects,
} from '../db/store';

/**
 * Project data structure
 */
export interface Project {
  id: string;              // Unique identifier
  name: string;            // Project name
  createdAt: number;       // Timestamp when created
  order: number;           // Display order
}

/**
 * Todo Item data structure
 */
export interface TodoItem {
  id: string;              // Unique identifier
  text: string;            // Task description
  completed: boolean;      // Completion status
  createdAt: number;       // Timestamp when created
  updatedAt?: number;      // Timestamp when last modified (cloud sync)
  completedAt?: number;    // Timestamp when completed (optional)
  order: number;           // Display order
  sessionId?: number;      // Timer session when task was completed
  timeSpent?: number;      // Time spent in seconds
  projectId?: string;      // Associated project ID (optional)
  timeEstimateMinutes?: number;  // Planned focus time in minutes
  minutesAccumulated?: number;   // Focus minutes logged against this task
}

/**
 * Format a minute count as "30m", "1h", or "1h 30m"
 */
export const formatMinutes = (minutes: number): string => {
  if (minutes <= 0) return '0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

export const loadTodos = (): TodoItem[] => getCachedTodos();

export const saveTodos = (todos: TodoItem[]): void => {
  replaceTodos(todos);
  window.dispatchEvent(new CustomEvent('todosUpdated', { detail: todos }));
};

/**
 * Generate a unique ID for a todo item
 * @returns Unique string ID
 */
export const generateTodoId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};

/**
 * Create a new todo item
 * @param text - Task description
 * @returns New TodoItem object
 */
export const createTodo = (text: string, timeEstimateMinutes?: number): TodoItem => {
  const now = Date.now();
  return {
    id: generateTodoId(),
    text: text.trim(),
    completed: false,
    createdAt: now,
    updatedAt: now,
    order: now, // Use timestamp for simple ordering
    timeEstimateMinutes:
      timeEstimateMinutes && timeEstimateMinutes > 0 ? timeEstimateMinutes : undefined,
    minutesAccumulated: 0,
  };
};

/**
 * Format time spent in seconds to a readable string
 * @param seconds - Time in seconds
 * @returns Formatted time string (e.g., "2m 30s", "1h 5m")
 */
export const formatTimeSpent = (seconds: number): string => {
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    if (minutes > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${hours}h`;
  }

  if (secs > 0) {
    return `${minutes}m ${secs}s`;
  }
  return `${minutes}m`;
};

// ==================== Project Management Functions ====================

export const loadProjects = (): Project[] => getCachedProjects();

export const saveProjects = (projects: Project[]): void => {
  replaceProjects(projects);
  window.dispatchEvent(new CustomEvent('projectsUpdated', { detail: projects }));
};

/**
 * Generate a unique ID for a project
 * @returns Unique string ID
 */
export const generateProjectId = (): string => {
  return `project-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};

/**
 * Create a new project
 * @param name - Project name
 * @returns New Project object
 */
export const createProject = (name: string): Project => {
  return {
    id: generateProjectId(),
    name: name.trim(),
    createdAt: Date.now(),
    order: Date.now(), // Use timestamp for simple ordering
  };
};

/**
 * Delete a project and optionally remove projectId from todos
 * @param projectId - ID of project to delete
 * @param todos - Array of todos to update (will be modified)
 * @returns Updated todos array with projectId removed
 */
export const deleteProjectFromTodos = (projectId: string, todos: TodoItem[]): TodoItem[] => {
  return todos.map(todo => {
    if (todo.projectId === projectId) {
      const { projectId, ...todoWithoutProject } = todo;
      return todoWithoutProject;
    }
    return todo;
  });
};

/**
 * Reorder todos within a list and update their order values
 * @param todos - Array of todos to reorder
 * @param activeIndex - Index of the item being dragged
 * @param overIndex - Index where the item is being dropped
 * @returns Reordered array of todos with updated order values
 */
export const reorderTodos = (todos: TodoItem[], activeIndex: number, overIndex: number): TodoItem[] => {
  const reordered = [...todos];
  const [removed] = reordered.splice(activeIndex, 1);
  reordered.splice(overIndex, 0, removed);

  // Update order values based on new positions (higher order = appears first)
  const now = Date.now();
  return reordered.map((todo, index) => ({
    ...todo,
    order: now - index, // More recent = higher order = appears first
  }));
};

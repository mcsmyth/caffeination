import Dexie, { Table } from 'dexie';
import type { TodoItem, Project } from '../utils/todoUtils';
import type { BrewDrinkId } from '../config/brewDrinks';

export interface FocusSession {
  id: string;
  startedAt: number;        // unix ms when timer started
  endedAt: number;          // unix ms when session completed
  durationSeconds: number;  // intended length (initialTime at start)
  completed: boolean;       // true if ran to 00:00
  taskIds?: string[];       // todo IDs completed during this session
  kind?: 'focus' | 'break'; // future-proofing; undefined treated as 'focus'
  drinkId?: BrewDrinkId;    // brewed anime café drink associated with this focus session
  updatedAt?: number;       // unix ms when record was last modified (cloud sync)
}

export interface StoredAsset {
  id: string;
  dataUrl: string;
  name: string;
  updatedAt: number;
}

export class CoffeeTimerDB extends Dexie {
  todos!: Table<TodoItem, string>;
  projects!: Table<Project, string>;
  sessions!: Table<FocusSession, string>;
  assets!: Table<StoredAsset, string>;

  constructor() {
    super('coffee-timer');
    this.version(1).stores({
      todos: 'id, completed, completedAt, sessionId, projectId, order',
      projects: 'id, order',
    });
    this.version(2).stores({
      todos: 'id, completed, completedAt, sessionId, projectId, order',
      projects: 'id, order',
      sessions: 'id, startedAt, endedAt, completed, kind',
    });
    this.version(3).stores({
      todos: 'id, completed, completedAt, sessionId, projectId, order',
      projects: 'id, order',
      sessions: 'id, startedAt, endedAt, completed, kind',
      assets: 'id, updatedAt',
    });
  }
}

export const db = new CoffeeTimerDB();

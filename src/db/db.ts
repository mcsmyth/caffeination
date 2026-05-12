import Dexie, { Table } from 'dexie';
import type { TodoItem, Project } from '../utils/todoUtils';

export class CoffeeTimerDB extends Dexie {
  todos!: Table<TodoItem, string>;
  projects!: Table<Project, string>;

  constructor() {
    super('coffee-timer');
    this.version(1).stores({
      todos: 'id, completed, completedAt, sessionId, projectId, order',
      projects: 'id, order',
    });
  }
}

export const db = new CoffeeTimerDB();

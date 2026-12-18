import Dexie, { type Table } from 'dexie'
import { isTodoPriority } from '../constants/priorities'
import type { TodoItem } from '../types'

class TodokoDatabase extends Dexie {
  todos!: Table<TodoItem, string>

  constructor() {
    super('todoko-local')
    this.version(1).stores({
      todos: 'id, status, dueDate, createdAt, archivedAt'
    })
  }
}

class TodoRepository {
  private readonly database = new TodokoDatabase()

  async list(): Promise<TodoItem[]> {
    const items = await this.database.todos.toArray()
    return items.map((item) => ({
      ...item,
      priority: isTodoPriority(item.priority) ? item.priority : 'medium',
      progress: Math.max(0, Math.min(100, Math.round(item.progress ?? 0))),
      note: item.note ?? '',
      dueDate: item.dueDate ?? '',
      dueTime: item.dueTime ?? ''
    }))
  }

  async put(todo: TodoItem): Promise<void> {
    await this.database.todos.put(todo)
  }

  async remove(id: string): Promise<void> {
    await this.database.todos.delete(id)
  }

  async removeMany(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    await this.database.todos.bulkDelete(ids)
  }

  async replaceAll(todos: TodoItem[]): Promise<void> {
    await this.database.transaction('rw', this.database.todos, async () => {
      await this.database.todos.clear()
      if (todos.length > 0) {
        await this.database.todos.bulkPut(todos)
      }
    })
  }
}

export const todoRepository = new TodoRepository()

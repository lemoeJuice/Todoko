import { ref } from 'vue'
import { defineStore } from 'pinia'
import { todoRepository } from '../data/todoRepository'
import type { TodoItem, TodoPriority } from '../types'

export interface NewTodoInput {
  title: string
  note: string
  dueDate: string
  dueTime: string
  priority: TodoPriority
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `todo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export const useTodoStore = defineStore('todos', () => {
  const todos = ref<TodoItem[]>([])
  const loaded = ref(false)

  async function load(): Promise<void> {
    if (loaded.value) return
    todos.value = await todoRepository.list()
    loaded.value = true
  }

  async function addTodo(input: NewTodoInput): Promise<TodoItem> {
    const now = Date.now()
    const item: TodoItem = {
      id: createId(),
      title: input.title.trim(),
      note: input.note.trim(),
      dueDate: input.dueDate,
      dueTime: input.dueDate ? input.dueTime : '',
      priority: input.priority,
      progress: 0,
      status: 'active',
      createdAt: now,
      updatedAt: now
    }
    todos.value = [item, ...todos.value]
    await todoRepository.put({ ...item })
    return item
  }

  async function updateTodo(id: string, patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>): Promise<void> {
    const index = todos.value.findIndex((item) => item.id === id)
    if (index === -1) return
    const updated: TodoItem = {
      ...todos.value[index],
      ...patch,
      updatedAt: Date.now()
    }
    todos.value[index] = updated
    await todoRepository.put({ ...updated })
  }

  async function setProgress(id: string, progress: number): Promise<void> {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)))
    await updateTodo(id, { progress: clamped })
  }

  async function completeTodo(id: string): Promise<void> {
    const now = Date.now()
    await updateTodo(id, {
      status: 'done',
      progress: 100,
      archivedAt: now
    })
  }

  async function discardOverdueTodo(id: string): Promise<void> {
    const now = Date.now()
    await updateTodo(id, {
      status: 'discarded',
      progress: 100,
      archivedAt: now
    })
  }

  async function restoreTodo(id: string, nextProgress: number): Promise<void> {
    const clamped = Math.max(0, Math.min(99, Math.round(nextProgress)))
    await updateTodo(id, {
      status: 'active',
      progress: clamped,
      archivedAt: undefined
    })
  }

  async function deleteTodo(id: string): Promise<void> {
    todos.value = todos.value.filter((item) => item.id !== id)
    await todoRepository.remove(id)
  }

  async function clearArchived(): Promise<void> {
    const archivedIds = todos.value.filter((item) => item.status !== 'active').map((item) => item.id)
    if (archivedIds.length === 0) return
    todos.value = todos.value.filter((item) => item.status === 'active')
    await todoRepository.removeMany(archivedIds)
  }

  async function replaceTodos(nextTodos: TodoItem[]): Promise<void> {
    todos.value = nextTodos.map((item) => ({ ...item }))
    await todoRepository.replaceAll(todos.value)
  }

  return {
    todos,
    loaded,
    load,
    addTodo,
    updateTodo,
    setProgress,
    completeTodo,
    discardOverdueTodo,
    restoreTodo,
    deleteTodo,
    clearArchived,
    replaceTodos
  }
})

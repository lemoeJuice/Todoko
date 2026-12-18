export type TodoPriority = 'special' | 'high' | 'medium' | 'low'

export type TodoStatus = 'active' | 'done' | 'discarded'

export type TodoBucket = 'overdue' | 'today' | 'upcoming' | 'nodue' | 'done'

export type AppTheme = 'mint' | 'blue'

export type DeadlinePresetType = 'duration' | 'thisWeek' | 'fixedDate'

export interface DeadlinePreset {
  id: string
  label: string
  type: DeadlinePresetType
  days?: number
  date?: string
}

export interface TodoItem {
  id: string
  title: string
  note: string
  dueDate: string
  dueTime: string
  priority: TodoPriority
  progress: number
  status: TodoStatus
  createdAt: number
  updatedAt: number
  archivedAt?: number
}

export interface BackupPayload {
  version: 1
  exportedAt: number
  todos: TodoItem[]
  deadlinePresets?: DeadlinePreset[]
  theme?: AppTheme
}

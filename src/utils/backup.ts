import { getPriorityPalette, isTodoPriority } from '../constants/priorities'
import type { AppTheme, BackupPayload, DeadlinePreset, TodoItem, TodoStatus } from '../types'
import { formatCompletedTime, formatDueDisplay, resolvePeriodEndDate, diffDays, toYmd } from './date'

function isValidStatus(value: unknown): value is TodoStatus {
  return value === 'active' || value === 'done' || value === 'discarded'
}

function isValidTheme(value: unknown): value is AppTheme {
  return value === 'mint' || value === 'blue'
}

function normalizePreset(item: unknown): DeadlinePreset | null {
  if (!item || typeof item !== 'object') return null
  const candidate = item as Omit<Partial<DeadlinePreset>, 'type'> & { type?: string }
  if (typeof candidate.id !== 'string' || typeof candidate.label !== 'string' || !candidate.label.trim()) return null
  if (candidate.type === 'thisWeek') {
    return { id: candidate.id, label: candidate.label, type: 'periodEnd', periodUnit: 'week', periodCount: 1 }
  }
  if (candidate.type === 'periodEnd') {
    const unit = candidate.periodUnit
    const count = candidate.periodCount
    if ((unit !== 'week' && unit !== 'month') || typeof count !== 'number' || !Number.isInteger(count) || count < 1) {
      return null
    }
    const todayYmd = toYmd()
    const target = resolvePeriodEndDate(unit, count, todayYmd)
    if (diffDays(todayYmd, target) >= 180) return null
    return {
      id: candidate.id,
      label: candidate.label.trim(),
      type: 'periodEnd',
      periodUnit: unit,
      periodCount: count
    }
  }
  if (candidate.type === 'duration') {
    if (typeof candidate.days === 'number' && Number.isInteger(candidate.days) && candidate.days >= 0 && candidate.days <= 180) {
      return { id: candidate.id, label: candidate.label.trim(), type: 'duration', days: candidate.days }
    }
    return null
  }
  if (candidate.type === 'fixedDate') {
    if (typeof candidate.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(candidate.date)) {
      return { id: candidate.id, label: candidate.label.trim(), type: 'fixedDate', date: candidate.date }
    }
    return null
  }
  return null
}

function normalizeTodo(item: unknown): TodoItem {
  if (!item || typeof item !== 'object') {
    throw new Error('备份文件中存在无效的条目结构')
  }
  const candidate = item as Partial<TodoItem>
  if (typeof candidate.id !== 'string' || !candidate.id) {
    throw new Error('备份条目缺少有效 id')
  }
  if (typeof candidate.title !== 'string' || !candidate.title.trim()) {
    throw new Error('备份条目缺少有效标题')
  }
  if (!isTodoPriority(candidate.priority)) {
    throw new Error('备份条目包含未知优先级')
  }
  if (!isValidStatus(candidate.status)) {
    throw new Error('备份条目包含未知状态')
  }
  const progress = typeof candidate.progress === 'number'
    ? Math.max(0, Math.min(100, Math.round(candidate.progress)))
    : 0
  const createdAt = typeof candidate.createdAt === 'number' ? candidate.createdAt : Date.now()
  const updatedAt = typeof candidate.updatedAt === 'number' ? candidate.updatedAt : createdAt

  return {
    id: candidate.id,
    title: candidate.title.trim(),
    note: typeof candidate.note === 'string' ? candidate.note : '',
    dueDate: typeof candidate.dueDate === 'string' ? candidate.dueDate : '',
    dueTime: typeof candidate.dueTime === 'string' ? candidate.dueTime : '',
    priority: candidate.priority,
    progress,
    status: candidate.status,
    createdAt,
    updatedAt,
    archivedAt: typeof candidate.archivedAt === 'number' ? candidate.archivedAt : undefined
  }
}

export function createBackup(
  todos: TodoItem[],
  deadlinePresets?: DeadlinePreset[],
  theme?: AppTheme
): BackupPayload {
  return {
    version: 1,
    exportedAt: Date.now(),
    todos: todos.map((item) => ({ ...item })),
    deadlinePresets: deadlinePresets?.map((p) => ({ ...p })),
    theme
  }
}

export function parseBackup(rawText: string): BackupPayload {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件结构无效')
  }

  const data = parsed as Partial<BackupPayload>
  if (data.version !== 1 || !Array.isArray(data.todos)) {
    throw new Error('不支持的备份版本或缺少 todos 数据')
  }

  const seenIds = new Set<string>()
  const todos = data.todos.map((rawItem) => {
    const item = normalizeTodo(rawItem)
    if (seenIds.has(item.id)) {
      throw new Error(`备份包含重复条目 ID: ${item.id}`)
    }
    seenIds.add(item.id)
    return item
  })

  const deadlinePresets = Array.isArray(data.deadlinePresets)
    ? data.deadlinePresets.map(normalizePreset).filter((p): p is DeadlinePreset => p !== null)
    : undefined

  return {
    version: 1,
    exportedAt: typeof data.exportedAt === 'number' ? data.exportedAt : Date.now(),
    todos,
    deadlinePresets,
    theme: isValidTheme(data.theme) ? data.theme : undefined
  }
}

function escapeCsvCell(value: string): string {
  const escaped = value.replace(/"/g, '""')
  return `"${escaped}"`
}

export function createCsv(todos: TodoItem[]): string {
  const header = ['标题', '状态', '优先级', '进度', '截止日期', '截止时间', '备注', '创建时间', '归档时间']
  const statusMap: Record<TodoStatus, string> = {
    active: '待办',
    done: '已完成',
    discarded: '已过期丢弃'
  }
  const rows = todos.map((item) => [
    item.title,
    statusMap[item.status],
    getPriorityPalette(item.priority).label,
    `${item.progress}%`,
    item.dueDate || '无期限',
    item.dueDate ? (item.dueTime || '24:00') : '',
    item.note,
    new Date(item.createdAt).toLocaleString('zh-CN'),
    item.archivedAt ? new Date(item.archivedAt).toLocaleString('zh-CN') : ''
  ].map(escapeCsvCell).join(','))

  return `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\n')}`
}

export function createMarkdown(todos: TodoItem[]): string {
  const active = todos.filter((t) => t.status === 'active')
  const archived = todos.filter((t) => t.status !== 'active')
  const lines: string[] = ['# Todoko 待办清单', '']

  if (active.length > 0) {
    lines.push('## 进行中', '')
    active.forEach((item) => {
      const due = item.dueDate ? ` · ${formatDueDisplay(item.dueDate, item.dueTime)}` : ''
      const prio = getPriorityPalette(item.priority).label
      const note = item.note ? ` — ${item.note}` : ''
      lines.push(`- [ ] **${item.title}** (${prio}, ${item.progress}%${due})${note}`)
    })
    lines.push('')
  }

  if (archived.length > 0) {
    lines.push('## 已完成 / 已过期', '')
    archived.forEach((item) => {
      const tag = item.status === 'discarded' ? '[已过期] ' : ''
      const when = item.archivedAt ? ` (${formatCompletedTime(item.archivedAt)})` : ''
      lines.push(`- [x] ${tag}${item.title}${when}`)
    })
    lines.push('')
  }

  return lines.join('\n')
}

import { PRIORITY_ORDER } from '../constants/priorities'
import type { DeadlinePreset, PeriodUnit, TodoBucket, TodoItem } from '../types'

export function toYmd(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(ymd: string, offset: number): string {
  const date = new Date(`${ymd}T12:00:00`)
  date.setDate(date.getDate() + offset)
  return toYmd(date)
}

export function getThisWeekSunday(ymd: string): string {
  const date = new Date(`${ymd}T12:00:00`)
  const day = date.getDay()
  const diff = day === 0 ? 0 : 7 - day
  return addDays(ymd, diff)
}

export function getEndOfMonth(ymd: string): string {
  const date = new Date(`${ymd}T12:00:00`)
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0, 12, 0, 0)
  return toYmd(lastDay)
}

export function getNowTime(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

export function diffDays(fromYmd: string, toYmdStr: string): number {
  const from = new Date(`${fromYmd}T12:00:00`)
  const to = new Date(`${toYmdStr}T12:00:00`)
  return Math.round((to.getTime() - from.getTime()) / 86_400_000)
}

export function resolvePeriodEndDate(
  unit: PeriodUnit,
  count: number,
  baseYmd: string = toYmd()
): string {
  const safeCount = Math.max(1, Math.round(count))
  if (unit === 'week') {
    return addDays(getThisWeekSunday(baseYmd), 7 * (safeCount - 1))
  }
  const date = new Date(`${baseYmd}T12:00:00`)
  const lastDay = new Date(date.getFullYear(), date.getMonth() + safeCount, 0, 12, 0, 0)
  return toYmd(lastDay)
}

export function resolvePresetDate(preset: DeadlinePreset, baseYmd: string = toYmd()): string {
  if (preset.type === 'periodEnd') {
    return resolvePeriodEndDate(preset.periodUnit ?? 'week', preset.periodCount ?? 1, baseYmd)
  }
  if ((preset.type as string) === 'thisWeek') return getThisWeekSunday(baseYmd)
  if (preset.type === 'fixedDate') return preset.date || baseYmd
  return addDays(baseYmd, preset.days ?? 0)
}

export function isDueOverdue(dueDate: string, dueTime: string, now: Date = new Date()): boolean {
  if (!dueDate) return false
  const todayYmd = toYmd(now)
  if (dueDate < todayYmd) return true
  if (dueDate === todayYmd) {
    if (dueTime && dueTime !== '24:00' && dueTime < getNowTime(now)) {
      return true
    }
  }
  return false
}

export function isTodoOverdue(todo: TodoItem, now: Date = new Date()): boolean {
  if (todo.status !== 'active') return false
  return isDueOverdue(todo.dueDate, todo.dueTime, now)
}

export function getTodoBucket(todo: TodoItem, now: Date = new Date()): TodoBucket {
  if (todo.status === 'done' || todo.status === 'discarded') return 'done'
  if (!todo.dueDate) return 'nodue'
  const todayYmd = toYmd(now)
  if (isDueOverdue(todo.dueDate, todo.dueTime, now)) return 'overdue'
  if (todo.dueDate === todayYmd) return 'today'
  return 'upcoming'
}

export function formatShortMd(ymd: string): string {
  if (!ymd) return ''
  const parts = ymd.split('-')
  if (parts.length !== 3) return ymd
  return `${Number(parts[1])}/${Number(parts[2])}`
}

export function formatDueDisplay(dueDate: string, dueTime: string, todayYmd: string = toYmd()): string {
  if (!dueDate) return ''
  if (dueDate === todayYmd) return dueTime || '24:00'
  return formatShortMd(dueDate)
}

export function formatCompletedTime(timestamp?: number): string {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const ymd = toYmd(date)
  if (ymd === toYmd()) {
    return getNowTime(date)
  }
  return formatShortMd(ymd)
}

function sortableTime(dueTime: string): string {
  return dueTime && dueTime !== '24:00' ? dueTime : '24:00'
}

export function compareOverdue(a: TodoItem, b: TodoItem): number {
  const byDate = a.dueDate.localeCompare(b.dueDate)
  if (byDate !== 0) return byDate
  const byTime = sortableTime(a.dueTime).localeCompare(sortableTime(b.dueTime))
  if (byTime !== 0) return byTime
  return a.createdAt - b.createdAt
}

export function compareToday(a: TodoItem, b: TodoItem): number {
  const byTime = sortableTime(a.dueTime).localeCompare(sortableTime(b.dueTime))
  if (byTime !== 0) return byTime
  const byPriority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  if (byPriority !== 0) return byPriority
  return a.createdAt - b.createdAt
}

export function compareUpcoming(a: TodoItem, b: TodoItem): number {
  const byDate = a.dueDate.localeCompare(b.dueDate)
  if (byDate !== 0) return byDate
  const byTime = sortableTime(a.dueTime).localeCompare(sortableTime(b.dueTime))
  if (byTime !== 0) return byTime
  const byPriority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  if (byPriority !== 0) return byPriority
  return a.createdAt - b.createdAt
}

export function compareNoDue(a: TodoItem, b: TodoItem): number {
  return a.createdAt - b.createdAt
}

export function compareDone(a: TodoItem, b: TodoItem): number {
  return (b.archivedAt ?? b.updatedAt) - (a.archivedAt ?? a.updatedAt)
}

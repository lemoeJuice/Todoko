import type { DeadlinePreset } from '../types'

export const DEFAULT_DEADLINE_PRESETS: DeadlinePreset[] = [
  { id: 'p-today', label: '今天', type: 'duration', days: 0 },
  { id: 'p-tomorrow', label: '明天', type: 'duration', days: 1 },
  { id: 'p-week', label: '这周内', type: 'periodEnd', periodUnit: 'week', periodCount: 1 },
  { id: 'p-1w', label: '一周', type: 'duration', days: 7 },
  { id: 'p-2w', label: '两周', type: 'duration', days: 14 }
]

export const PROGRESS_SNAP_STOPS = [0, 25, 50, 75, 100] as const

import type { TodoPriority } from '../types'

export interface PriorityPalette {
  id: TodoPriority
  label: string
  bg: string
  barBg?: string
  border: string
  fill: string
  fillBack: string
  wave: string
  bubble: string
  meta: string
  btnBg: string
  pillBg: string
  pillText: string
}

export const PRIORITY_LIST: PriorityPalette[] = [
  {
    id: 'special',
    label: '特别',
    bg: '#FDF5F6',
    border: '#F2D8DD',
    fill: '#F6D6DC',
    fillBack: 'rgba(246, 214, 220, 0.55)',
    wave: '#DF95A4',
    bubble: 'rgba(218, 118, 138, 0.46)',
    meta: '#AC586A',
    btnBg: '#C45B71',
    pillBg: '#FCE8EC',
    pillText: '#A3485B'
  },
  {
    id: 'high',
    label: '高优先',
    bg: '#FDFAF2',
    border: '#EFE3C4',
    fill: '#F6E6BC',
    fillBack: 'rgba(246, 230, 188, 0.55)',
    wave: '#D8B767',
    bubble: 'rgba(196, 156, 68, 0.44)',
    meta: '#917230',
    btnBg: '#A67E26',
    pillBg: '#FBF1D4',
    pillText: '#85651F'
  },
  {
    id: 'medium',
    label: '普通',
    bg: '#F4F9FD',
    border: '#D7E7F3',
    fill: '#D3E7F7',
    fillBack: 'rgba(211, 231, 247, 0.55)',
    wave: '#87B8DF',
    bubble: 'rgba(92, 156, 206, 0.44)',
    meta: '#4E7999',
    btnBg: '#3A7FB5',
    pillBg: '#E4F0FA',
    pillText: '#3A6B8F'
  },
  {
    id: 'low',
    label: '低优先',
    bg: '#FFFFFF',
    barBg: '#F5FBF8',
    border: '#DFECE7',
    fill: '#D8EFE7',
    fillBack: 'rgba(216, 239, 231, 0.55)',
    wave: '#8EC7B6',
    bubble: 'rgba(104, 178, 154, 0.44)',
    meta: '#5E7F78',
    btnBg: '#2F8773',
    pillBg: '#E5F4EE',
    pillText: '#2F7A69'
  }
]

export const PRIORITY_MAP = new Map<TodoPriority, PriorityPalette>(
  PRIORITY_LIST.map((item) => [item.id, item])
)

export const PRIORITY_ORDER: Record<TodoPriority, number> = {
  special: 0,
  high: 1,
  medium: 2,
  low: 3
}

export function getPriorityPalette(priority: TodoPriority): PriorityPalette {
  return PRIORITY_MAP.get(priority) ?? PRIORITY_LIST[2]
}

export function isTodoPriority(value: unknown): value is TodoPriority {
  return typeof value === 'string' && PRIORITY_MAP.has(value as TodoPriority)
}

export const OVERDUE_PALETTE = {
  bg: '#F6F6FA',
  border: '#E3E1EB',
  fill: '#E9E7F0',
  fillBack: 'rgba(233, 231, 240, 0.55)',
  wave: '#BEB9CE',
  bubble: 'rgba(154, 148, 176, 0.34)',
  meta: '#7A778A',
  badgeBg: '#ECEAF3',
  badgeText: '#6A667A',
  btnBg: '#77728C'
} as const

export const DONE_PALETTE = {
  bg: '#ECF1EF',
  border: '#DCE4E1',
  text: '#7F938F',
  meta: '#959CA4'
} as const

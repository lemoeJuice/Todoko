import { ref } from 'vue'
import { defineStore } from 'pinia'
import { DEFAULT_DEADLINE_PRESETS } from '../constants/deadlines'
import type { AppTheme, DeadlinePreset } from '../types'

const PRESETS_STORAGE_KEY = 'todoko-deadline-presets'
const THEME_STORAGE_KEY = 'todoko-theme'

function normalizeLoadedPreset(raw: unknown): DeadlinePreset | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Omit<Partial<DeadlinePreset>, 'type'> & { type?: string }
  if (typeof p.id !== 'string' || typeof p.label !== 'string') return null
  if (p.type === 'thisWeek') {
    return { id: p.id, label: p.label, type: 'periodEnd', periodUnit: 'week', periodCount: 1 }
  }
  return p as DeadlinePreset
}

function loadPresets(): DeadlinePreset[] {
  try {
    const raw = globalThis.localStorage?.getItem(PRESETS_STORAGE_KEY)
    if (!raw) return DEFAULT_DEADLINE_PRESETS.map((p) => ({ ...p }))
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.map(normalizeLoadedPreset).filter((p): p is DeadlinePreset => p !== null)
    }
  } catch {
    // Ignore storage read failure
  }
  return DEFAULT_DEADLINE_PRESETS.map((p) => ({ ...p }))
}

function loadTheme(): AppTheme {
  try {
    const raw = globalThis.localStorage?.getItem(THEME_STORAGE_KEY)
    return raw === 'blue' ? 'blue' : 'mint'
  } catch {
    return 'mint'
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const deadlinePresets = ref<DeadlinePreset[]>(loadPresets())
  const theme = ref<AppTheme>(loadTheme())

  function persistPresets(): void {
    try {
      globalThis.localStorage?.setItem(PRESETS_STORAGE_KEY, JSON.stringify(deadlinePresets.value))
    } catch {
      // Ignore storage write failure
    }
  }

  function addPreset(preset: Omit<DeadlinePreset, 'id'>): void {
    deadlinePresets.value = [
      ...deadlinePresets.value,
      { ...preset, id: `cd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
    ]
    persistPresets()
  }

  function removePreset(id: string): void {
    deadlinePresets.value = deadlinePresets.value.filter((item) => item.id !== id)
    persistPresets()
  }

  function restoreDefaultPresets(): void {
    deadlinePresets.value = DEFAULT_DEADLINE_PRESETS.map((p) => ({ ...p }))
    persistPresets()
  }

  function setTheme(nextTheme: AppTheme): void {
    theme.value = nextTheme
    try {
      globalThis.localStorage?.setItem(THEME_STORAGE_KEY, nextTheme)
    } catch {
      // Ignore storage write failure
    }
  }

  function replaceSettings(nextPresets?: DeadlinePreset[], nextTheme?: AppTheme): void {
    if (nextPresets) {
      deadlinePresets.value = nextPresets.map((p) => ({ ...p }))
      persistPresets()
    }
    if (nextTheme) {
      setTheme(nextTheme)
    }
  }

  return {
    deadlinePresets,
    theme,
    addPreset,
    removePreset,
    restoreDefaultPresets,
    setTheme,
    replaceSettings
  }
})

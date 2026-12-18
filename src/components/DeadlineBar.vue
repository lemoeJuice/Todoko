<script setup lang="ts">
import { ref, watch } from 'vue'
import { useSettingsStore } from '../stores/settingsStore'
import { addDays, formatShortMd, resolvePresetDate, toYmd } from '../utils/date'
import type { DeadlinePreset } from '../types'

const props = defineProps<{
  dueDate: string
}>()

const emit = defineEmits<{
  select: [dueDate: string]
}>()

const settingsStore = useSettingsStore()
const manualInput = ref<HTMLInputElement | null>(null)
const plusDays = ref<number | null>(null)

function inferActiveId(): string {
  if (!props.dueDate) return 'nodue'
  const todayYmd = toYmd()
  const match = settingsStore.deadlinePresets.find(
    (preset) => resolvePresetDate(preset, todayYmd) === props.dueDate
  )
  return match ? match.id : 'manual'
}

const activeId = ref<string>(inferActiveId())

watch(
  () => props.dueDate,
  (nextDate) => {
    if (!nextDate) {
      activeId.value = 'nodue'
      return
    }
    const todayYmd = toYmd()
    if (activeId.value === 'plus-n' && plusDays.value !== null && addDays(todayYmd, plusDays.value) === nextDate) {
      return
    }
    if (activeId.value === 'manual') return
    const match = settingsStore.deadlinePresets.find(
      (preset) => resolvePresetDate(preset, todayYmd) === nextDate
    )
    activeId.value = match ? match.id : 'manual'
  }
)

function selectPreset(preset: DeadlinePreset): void {
  activeId.value = preset.id
  emit('select', resolvePresetDate(preset, toYmd()))
}

function handlePlusChange(event: Event): void {
  const select = event.target as HTMLSelectElement
  const days = Number(select.value)
  if (!days || days < 1 || days > 180) return
  plusDays.value = days
  activeId.value = 'plus-n'
  emit('select', addDays(toYmd(), days))
}

function openManualPicker(): void {
  const el = manualInput.value
  if (el && typeof el.showPicker === 'function') {
    try {
      el.showPicker()
    } catch {
      // Fallback handled by native overlay click
    }
  }
}

function handleManualChange(event: Event): void {
  const input = event.target as HTMLInputElement
  if (!input.value) return
  activeId.value = 'manual'
  emit('select', input.value)
}

function selectNoDue(): void {
  activeId.value = 'nodue'
  emit('select', '')
}
</script>

<template>
  <div class="deadline-bar" @pointerdown.stop>
    <span class="deadline-label">期限</span>
    <div class="deadline-track no-scrollbar">
      <div class="deadline-pills">
        <button
          v-for="preset in settingsStore.deadlinePresets"
          :key="preset.id"
          type="button"
          class="deadline-pill"
          :class="{ active: activeId === preset.id }"
          @click.stop="selectPreset(preset)"
        >
          {{ preset.label }}
        </button>

        <label
          class="deadline-pill"
          :class="{ active: activeId === 'plus-n' }"
          @pointerdown.stop
          @click.stop
        >
          <span>{{ activeId === 'plus-n' && plusDays ? `+${plusDays}天` : '+n天' }}</span>
          <select
            class="native-overlay-input"
            aria-label="选择延后天数（1到180天）"
            :value="plusDays ?? ''"
            @pointerdown.stop
            @click.stop
            @change="handlePlusChange"
          >
            <option value="" disabled>选择天数</option>
            <option v-for="n in 180" :key="n" :value="n">
              +{{ n }} 天（{{ formatShortMd(addDays(toYmd(), n)) }}）
            </option>
          </select>
        </label>

        <label
          class="deadline-pill"
          :class="{ active: activeId === 'manual' }"
          @pointerdown.stop
          @click.stop="openManualPicker"
        >
          <span>{{ activeId === 'manual' && dueDate ? `指定 ${formatShortMd(dueDate)}` : '指定日期' }}</span>
          <input
            ref="manualInput"
            type="date"
            aria-label="指定截止日期"
            class="native-overlay-input"
            :value="dueDate"
            @change="handleManualChange"
          />
        </label>

        <button
          type="button"
          class="deadline-pill"
          :class="{ active: activeId === 'nodue' }"
          @click.stop="selectNoDue"
        >
          无期限
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.deadline-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.deadline-label {
  padding-left: 6px;
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  flex-shrink: 0;
}

.deadline-track {
  flex: 1 1 0%;
  min-width: 0;
  overflow-x: auto;
  display: flex;
  align-items: center;
}

.deadline-pills {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  flex-shrink: 0;
}

.deadline-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid #dfece7;
  background: #f6faf8;
  color: #637c79;
  font-size: 11.5px;
  font-weight: 650;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.deadline-pill.active {
  background: #dff2eb;
  border-color: #8ac5b3;
  color: #25695a;
}
</style>

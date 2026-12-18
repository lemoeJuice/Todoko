<script setup lang="ts">
import { ref, watch } from 'vue'
import { useSettingsStore } from '../stores/settingsStore'
import { addDays, formatShortMd, resolvePresetDate, toYmd } from '../utils/date'
import type { DeadlinePreset } from '../types'

const props = defineProps<{
  dueDate: string
  dueTime: string
}>()

const emit = defineEmits<{
  selectDate: [dueDate: string]
  selectTime: [dueTime: string]
}>()

const settingsStore = useSettingsStore()
const trackRef = ref<HTMLElement | null>(null)
const manualInput = ref<HTMLInputElement | null>(null)
const timeInput = ref<HTMLInputElement | null>(null)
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
  emit('selectDate', resolvePresetDate(preset, toYmd()))
}

function handlePlusChange(event: Event): void {
  const select = event.target as HTMLSelectElement
  const days = Number(select.value)
  if (!days || days < 1 || days > 180) return
  plusDays.value = days
  activeId.value = 'plus-n'
  emit('selectDate', addDays(toYmd(), days))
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
  emit('selectDate', input.value)
}

function selectNoDue(): void {
  activeId.value = 'nodue'
  emit('selectDate', '')
}

function openTimePicker(): void {
  const el = timeInput.value
  if (el && typeof el.showPicker === 'function') {
    try {
      el.showPicker()
    } catch {
      // Fallback handled by native overlay click
    }
  }
}

function handleTimeChange(event: Event): void {
  const input = event.target as HTMLInputElement
  emit('selectTime', input.value)
}

function handleWheel(event: WheelEvent): void {
  const el = trackRef.value
  if (!el || el.scrollWidth <= el.clientWidth) return
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && event.deltaY !== 0) {
    el.scrollLeft += event.deltaY
    event.preventDefault()
  }
}
</script>

<template>
  <div class="deadline-bar" @pointerdown.stop>
    <span class="deadline-label">期限</span>

    <div ref="trackRef" class="deadline-track" @wheel="handleWheel">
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

    <span class="deadline-divider" aria-hidden="true" />

    <label
      class="time-pill"
      :class="{ dimmed: !dueDate }"
      @pointerdown.stop
      @click.stop="openTimePicker"
    >
      <span>{{ dueTime || '24:00' }}</span>
      <input
        ref="timeInput"
        type="time"
        aria-label="截止时间"
        class="native-overlay-input"
        :value="dueTime"
        @change="handleTimeChange"
      />
    </label>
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
  overflow-y: hidden;
  display: flex;
  align-items: center;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.deadline-track::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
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

.deadline-divider {
  width: 1px;
  height: 16px;
  background: #dfece7;
  flex-shrink: 0;
}

.time-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid #dfece7;
  background: #f6faf8;
  color: #5e7f78;
  font-size: 11.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
}

.time-pill.dimmed {
  opacity: 0.55;
}
</style>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { PROGRESS_SNAP_STOPS } from '../constants/deadlines'
import { DONE_PALETTE, OVERDUE_PALETTE, PRIORITY_LIST, getPriorityPalette } from '../constants/priorities'
import { formatCompletedTime, formatDueDisplay, isTodoOverdue, toYmd } from '../utils/date'
import type { TodoItem, TodoPriority } from '../types'
import DeadlineBar from './DeadlineBar.vue'
import SodaCanvas from './SodaCanvas.vue'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  todo: TodoItem
  isExpanded: boolean
  nowTick: number
}>()

const emit = defineEmits<{
  expand: [id: string]
  collapse: []
  updateProgress: [id: string, progress: number]
  updateFields: [id: string, patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>, shouldFlip: boolean]
  complete: [id: string]
  discard: [id: string]
  restore: [id: string, nextProgress: number]
  delete: [id: string]
}>()

const barRef = ref<HTMLElement | null>(null)
const sodaRef = ref<InstanceType<typeof SodaCanvas> | null>(null)
const titleInputRef = ref<HTMLInputElement | null>(null)
const editTimeInputRef = ref<HTMLInputElement | null>(null)

const isEditingTitle = ref(false)
const draftTitle = ref(props.todo.title)
const draftNote = ref(props.todo.note)
const ddlPickerOpen = ref(false)
const isDragging = ref(false)
const localProgress = ref(props.todo.progress)
const lastSnappedStop = ref<number | null>(null)

watch(
  () => props.todo.progress,
  (val) => {
    if (!isDragging.value) {
      localProgress.value = val
    }
  }
)

watch(
  () => props.todo.title,
  (val) => {
    if (!isEditingTitle.value) draftTitle.value = val
  }
)

watch(
  () => props.todo.note,
  (val) => {
    draftNote.value = val
  }
)

watch(
  () => props.isExpanded,
  (expanded) => {
    if (!expanded) {
      ddlPickerOpen.value = false
      isEditingTitle.value = false
    }
  }
)

const palette = computed(() => getPriorityPalette(props.todo.priority))
const isDone = computed(() => props.todo.status === 'done')
const isDiscarded = computed(() => props.todo.status === 'discarded')
const isArchived = computed(() => isDone.value || isDiscarded.value)
const isOverdue = computed(() => {
  void props.nowTick
  return isTodoOverdue(props.todo, new Date())
})

const todayYmd = computed(() => {
  void props.nowTick
  return toYmd()
})

const dueText = computed(() => formatDueDisplay(props.todo.dueDate, props.todo.dueTime, todayYmd.value))
const inlineArchivedDate = computed(() => {
  if (isDone.value) return formatCompletedTime(props.todo.archivedAt) || dueText.value
  return dueText.value
})

const showCollapsedNote = computed(
  () => !isOverdue.value && !isArchived.value && localProgress.value < 100 && Boolean(props.todo.note)
)

const showConfirmButton = computed(
  () => !isArchived.value && localProgress.value >= 100
)

const cardStyle = computed(() => {
  if (props.isExpanded) {
    return {
      backgroundColor: '#FFFFFF',
      borderColor: palette.value.border
    }
  }
  if (isDone.value) {
    return {
      backgroundColor: DONE_PALETTE.bg,
      borderColor: DONE_PALETTE.border
    }
  }
  if (isDiscarded.value || isOverdue.value) {
    return {
      backgroundColor: OVERDUE_PALETTE.bg,
      borderColor: OVERDUE_PALETTE.border
    }
  }
  return {
    backgroundColor: palette.value.bg,
    borderColor: palette.value.border
  }
})

const barStyle = computed(() => {
  if (props.isExpanded) {
    return {
      height: '34px',
      backgroundColor: palette.value.barBg ?? palette.value.bg,
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: palette.value.border
    }
  }
  return {
    height: '40px',
    backgroundColor: 'transparent',
    borderWidth: '0px',
    borderStyle: 'solid',
    borderColor: 'transparent'
  }
})

function applyMagneticSnap(rawPct: number): number {
  const clamped = Math.max(0, Math.min(100, rawPct))
  for (const stop of PROGRESS_SNAP_STOPS) {
    if (Math.abs(clamped - stop) <= 6) {
      if (lastSnappedStop.value !== stop) {
        lastSnappedStop.value = stop
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(6)
        }
      }
      return stop
    }
  }
  lastSnappedStop.value = null
  return clamped
}

// Pointer drag vs tap-to-expand on the capsule/bar
let pointerDown = false
let startX = 0
let moved = false

function updateFromPointer(clientX: number): void {
  const el = barRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return
  const rawPct = Math.round(((clientX - rect.left) / rect.width) * 100)
  const snapped = applyMagneticSnap(rawPct)
  localProgress.value = snapped
  sodaRef.value?.notifyDrag(clientX)
}

function onBarPointerDown(event: PointerEvent): void {
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, select, label')) return
  pointerDown = true
  moved = false
  startX = event.clientX
  lastSnappedStop.value = null
  barRef.value?.setPointerCapture(event.pointerId)
}

function onBarPointerMove(event: PointerEvent): void {
  if (!pointerDown) return
  if (!moved && Math.abs(event.clientX - startX) >= 6) {
    moved = true
    isDragging.value = true
  }
  if (moved) {
    updateFromPointer(event.clientX)
  }
}

function finishPointer(event: PointerEvent): void {
  if (!pointerDown) return
  pointerDown = false
  const wasMoved = moved
  moved = false
  isDragging.value = false
  sodaRef.value?.resetDrag()
  if (barRef.value?.hasPointerCapture(event.pointerId)) {
    barRef.value.releasePointerCapture(event.pointerId)
  }

  if (!wasMoved) {
    if (!props.isExpanded) {
      emit('expand', props.todo.id)
    }
    return
  }

  if (isArchived.value && localProgress.value < 100) {
    emit('restore', props.todo.id, localProgress.value)
  } else {
    emit('updateProgress', props.todo.id, localProgress.value)
  }
}

function handleRow1Click(event: MouseEvent): void {
  const target = event.target as HTMLElement | null
  if (target?.closest('.edit-title-btn, .title-input, .ddl-pill')) return
  emit('collapse')
}

function startTitleEdit(): void {
  draftTitle.value = props.todo.title
  isEditingTitle.value = true
  void nextTick(() => {
    titleInputRef.value?.focus()
    titleInputRef.value?.select()
  })
}

function commitTitleEdit(): void {
  const nextTitle = draftTitle.value.trim() || props.todo.title
  draftTitle.value = nextTitle
  isEditingTitle.value = false
  if (nextTitle !== props.todo.title) {
    emit('updateFields', props.todo.id, { title: nextTitle }, false)
  }
}

function handleDateSelect(nextDate: string): void {
  const nextTime = nextDate ? props.todo.dueTime : ''
  emit('updateFields', props.todo.id, { dueDate: nextDate, dueTime: nextTime }, true)
}

function openEditTimePicker(): void {
  const el = editTimeInputRef.value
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
  const nextDate = props.todo.dueDate || todayYmd.value
  emit('updateFields', props.todo.id, { dueDate: nextDate, dueTime: input.value }, true)
}

function handleNoteInput(): void {
  emit('updateFields', props.todo.id, { note: draftNote.value }, false)
}

function selectPriority(priority: TodoPriority): void {
  if (priority === props.todo.priority) return
  emit('updateFields', props.todo.id, { priority }, true)
}

function confirmDelete(): void {
  if (!window.confirm(`确定删除「${props.todo.title}」吗？`)) return
  emit('delete', props.todo.id)
}
</script>

<template>
  <div class="flip-item" :data-task-id="todo.id">
    <div
      class="task-card"
      :class="isExpanded ? 'is-expanded' : 'is-collapsed'"
      :style="cardStyle"
    >
      <!-- Expanded Row 1: Click Title to Collapse + Edit Pencil + Clickable DDL Pill -->
      <div class="expand-drawer">
        <div class="drawer-inner">
          <div class="row1-header" title="点击标题收起" @click="handleRow1Click">
            <div class="row1-title-group">
              <span v-if="!isEditingTitle" class="title-text">{{ todo.title }}</span>
              <input
                v-else
                ref="titleInputRef"
                v-model="draftTitle"
                type="text"
                maxlength="80"
                class="title-input"
                @blur="commitTitleEdit"
                @keydown.enter="commitTitleEdit"
              />
              <button
                v-if="!isEditingTitle"
                type="button"
                class="edit-title-btn"
                title="修改标题"
                aria-label="修改标题"
                @click.stop="startTitleEdit"
              >
                <UiIcon name="edit" :size="12" :stroke-width="2.2" />
              </button>
            </div>
            <button
              type="button"
              class="ddl-pill"
              :style="{ backgroundColor: palette.pillBg, color: palette.pillText }"
              @click.stop="ddlPickerOpen = !ddlPickerOpen"
            >
              {{ todo.dueDate ? (todo.dueDate === todayYmd ? `今天 ${todo.dueTime || '24:00'}` : dueText) : '无期限' }}
            </button>
          </div>

          <div class="sub-drawer" :class="{ 'is-open': isExpanded && ddlPickerOpen }">
            <div class="drawer-inner">
              <div class="ddl-picker-wrap">
                <DeadlineBar :due-date="todo.dueDate" @select="handleDateSelect" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Row 2: The Capsule itself (Progress Bar + Soda Canvas) -->
      <div
        ref="barRef"
        class="bar-shell"
        :style="barStyle"
        @pointerdown="onBarPointerDown"
        @pointermove="onBarPointerMove"
        @pointerup="finishPointer"
        @pointercancel="finishPointer"
      >
        <SodaCanvas
          ref="sodaRef"
          :progress="localProgress"
          :priority="todo.priority"
          :is-overdue="isOverdue"
          :is-archived="isArchived"
          :is-expanded="isExpanded"
          :is-dragging="isDragging"
        />

        <!-- Collapsed Content -->
        <div v-if="!isExpanded" class="bar-content">
          <div class="bar-left">
            <span v-if="isDone" class="done-check" aria-hidden="true">
              <UiIcon name="check" :size="13" :stroke-width="2.6" />
            </span>
            <span v-if="isDiscarded" class="expired-badge">已过期</span>
            <span
              class="collapsed-title"
              :class="{ 'is-done': isDone, 'is-discarded': isDiscarded }"
            >
              {{ todo.title }}
            </span>
            <span
              v-if="(isOverdue || isArchived) && inlineArchivedDate"
              class="inline-date"
              :class="{ 'is-done': isDone }"
            >
              {{ inlineArchivedDate }}
            </span>
            <span
              class="note-snippet"
              :class="{ 'is-hidden': !showCollapsedNote }"
              :style="{ color: palette.meta }"
            >
              {{ todo.note }}
            </span>
          </div>

          <div class="bar-right">
            <span v-if="isDragging" class="pct-pill">{{ localProgress }}%</span>
            <span
              v-else-if="!isOverdue && !isArchived && localProgress < 100 && dueText"
              class="collapsed-due"
              :style="{ color: palette.meta }"
            >
              {{ dueText }}
            </span>

            <button
              type="button"
              class="confirm-btn"
              :class="{ 'is-hidden': !showConfirmButton }"
              :style="{ backgroundColor: isOverdue ? OVERDUE_PALETTE.btnBg : palette.btnBg }"
              @click.stop="emit('complete', todo.id)"
            >
              确认完成
            </button>

            <button
              v-if="isOverdue && localProgress < 100"
              type="button"
              class="overdue-action-btn"
              @click.stop="emit('discard', todo.id)"
            >
              丢弃
            </button>

            <button
              v-if="isDiscarded"
              type="button"
              class="overdue-action-btn"
              @click.stop="emit('restore', todo.id, 20)"
            >
              撤销
            </button>
          </div>
        </div>

        <!-- Expanded Progress Bar Content -->
        <div v-else class="bar-content">
          <span class="expanded-bar-hint" :style="{ color: palette.meta }">
            {{ isArchived ? '向左拖回进度条即可恢复待办' : '向右滑动调整进度' }}
          </span>
          <div class="bar-right">
            <span class="pct-pill">{{ localProgress }}%</span>
            <button
              v-if="showConfirmButton"
              type="button"
              class="confirm-btn"
              :style="{ backgroundColor: isOverdue ? OVERDUE_PALETTE.btnBg : palette.btnBg }"
              @click.stop="emit('complete', todo.id)"
            >
              确认完成
            </button>
          </div>
        </div>
      </div>

      <!-- Expanded Row 3 (Time left + Note right) + Row 4 (4 Priority Buttons + Delete) -->
      <div class="expand-drawer">
        <div class="drawer-inner">
          <div class="expanded-bottom">
            <div class="note-time-row">
              <label
                class="time-box"
                :class="{ dimmed: !todo.dueDate }"
                @pointerdown.stop
                @click.stop="openEditTimePicker"
              >
                <span>{{ todo.dueTime || '24:00' }}</span>
                <input
                  ref="editTimeInputRef"
                  type="time"
                  aria-label="截止时间"
                  class="native-overlay-input"
                  :value="todo.dueTime"
                  @change="handleTimeChange"
                />
              </label>
              <input
                v-model="draftNote"
                type="text"
                maxlength="120"
                placeholder="备注"
                aria-label="任务备注"
                class="note-box"
                @input="handleNoteInput"
              />
            </div>

            <div class="priority-delete-row">
              <div class="priority-grid">
                <button
                  v-for="item in PRIORITY_LIST"
                  :key="item.id"
                  type="button"
                  class="priority-btn"
                  :style="{
                    backgroundColor: todo.priority === item.id ? item.fill : item.bg,
                    borderColor: todo.priority === item.id ? item.wave : item.border,
                    color: todo.priority === item.id ? item.pillText : item.meta,
                    opacity: todo.priority === item.id ? 1 : 0.82
                  }"
                  @click.stop="selectPriority(item.id)"
                >
                  {{ item.label }}
                </button>
              </div>
              <button
                type="button"
                class="delete-icon-btn"
                title="删除这条待办"
                aria-label="删除这条待办"
                @click.stop="confirmDelete"
              >
                <UiIcon name="trash" :size="14" :stroke-width="2" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.row1-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  cursor: pointer;
}

.row1-title-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.title-text {
  font-size: 14px;
  font-weight: 750;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.title-input {
  flex: 1;
  min-width: 0;
  padding: 2px 0;
  border: 0;
  border-bottom: 1.5px solid #8ec7b6;
  background: transparent;
  color: var(--ink);
  font-size: 14px;
  font-weight: 750;
  outline: none;
}

.edit-title-btn {
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #5e7f78;
  display: grid;
  place-items: center;
  opacity: 0.6;
  flex-shrink: 0;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}

.edit-title-btn:hover {
  opacity: 1;
  background: #eff6f3;
}

.ddl-pill {
  padding: 4px 11px;
  border: 0;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  flex-shrink: 0;
  transition: opacity 0.15s ease;
}

.ddl-pill:hover {
  opacity: 0.85;
}

.ddl-picker-wrap {
  padding-bottom: 10px;
}

.bar-shell {
  position: relative;
  width: 100%;
  border-radius: 20px;
  overflow: hidden;
  display: flex;
  align-items: center;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
  cursor: ew-resize;
  transition:
    height 0.42s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.34s ease,
    background-color 0.34s ease;
}

.bar-content {
  position: relative;
  z-index: 2;
  width: 100%;
  padding: 0 15px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  pointer-events: none;
}

.bar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.bar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.done-check {
  display: inline-flex;
  color: #7f938f;
  flex-shrink: 0;
}

.expired-badge {
  padding: 2px 7px;
  border-radius: 999px;
  background: #eceaf3;
  color: #6a667a;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}

.collapsed-title {
  font-weight: 750;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.collapsed-title.is-done {
  text-decoration: line-through;
  color: #7f938f;
}

.collapsed-title.is-discarded {
  color: #7a778a;
}

.inline-date {
  font-size: 11.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: #7a778a;
  flex-shrink: 0;
}

.inline-date.is-done {
  color: #959ca4;
}

.note-snippet {
  font-size: 11.5px;
  opacity: 0.78;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 150px;
  transition: opacity 0.22s ease, max-width 0.28s ease;
}

.note-snippet.is-hidden {
  opacity: 0;
  max-width: 0;
}

.collapsed-due {
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.pct-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 750;
}

.confirm-btn {
  pointer-events: auto;
  padding: 3px 10px;
  border: 0;
  border-radius: 999px;
  color: #ffffff;
  font-size: 11px;
  font-weight: 750;
  box-shadow: 0 2px 6px rgba(36, 59, 58, 0.14);
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.confirm-btn.is-hidden {
  opacity: 0;
  transform: scale(0.86);
  pointer-events: none;
  position: absolute;
  right: 15px;
}

.overdue-action-btn {
  pointer-events: auto;
  padding: 3px 10px;
  border: 0;
  border-radius: 999px;
  background: #eceaf3;
  color: #6a667a;
  font-size: 11px;
  font-weight: 700;
  transition: opacity 0.15s ease;
}

.overdue-action-btn:hover {
  opacity: 0.82;
}

.expanded-bar-hint {
  font-size: 11.5px;
  font-weight: 650;
}

.expanded-bottom {
  margin-top: 11px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.note-time-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.time-box {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 11px;
  border-radius: 12px;
  border: 1px solid #dfece7;
  background: #fafdfc;
  color: #5e7f78;
  font-size: 12px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
  cursor: pointer;
}

.time-box.dimmed {
  opacity: 0.55;
}

.note-box {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid #dfece7;
  background: #fafdfc;
  color: var(--ink);
  font-size: 12px;
  outline: none;
}

.note-box:focus {
  border-color: #9ecfc0;
  background: #ffffff;
  outline: none;
}

.priority-delete-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.priority-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.priority-btn {
  padding: 7px 4px;
  border-radius: 12px;
  border-width: 1px;
  border-style: solid;
  font-size: 11.5px;
  font-weight: 750;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, opacity 0.16s ease;
}

.delete-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid #f0e3e5;
  background: #fdf7f8;
  color: #b46a79;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.delete-icon-btn:hover {
  background: #fae8ec;
  color: #9e4859;
}
</style>

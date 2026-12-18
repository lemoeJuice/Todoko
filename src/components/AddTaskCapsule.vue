<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { PRIORITY_LIST } from '../constants/priorities'
import { toYmd } from '../utils/date'
import type { NewTodoInput } from '../stores/todoStore'
import type { TodoPriority } from '../types'
import DeadlineBar from './DeadlineBar.vue'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  isOpen: boolean
}>()

const emit = defineEmits<{
  open: []
  close: []
  submit: [payload: NewTodoInput]
}>()

const title = ref('')
const note = ref('')
const dueDate = ref(toYmd())
const dueTime = ref('')
const shaking = ref(false)
const titleInputRef = ref<HTMLInputElement | null>(null)

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      dueDate.value = toYmd()
      dueTime.value = ''
      void nextTick(() => {
        window.setTimeout(() => titleInputRef.value?.focus(), 90)
      })
    } else {
      title.value = ''
      note.value = ''
    }
  }
)

function handleDateSelect(nextDate: string): void {
  dueDate.value = nextDate
  if (!nextDate) {
    dueTime.value = ''
  }
}

function handleTimeSelect(nextTime: string): void {
  if (!dueDate.value) {
    dueDate.value = toYmd()
  }
  dueTime.value = nextTime
}

function submitWithPriority(priority: TodoPriority): void {
  const trimmed = title.value.trim()
  if (!trimmed) {
    shaking.value = false
    void nextTick(() => {
      shaking.value = true
      titleInputRef.value?.focus()
    })
    return
  }

  emit('submit', {
    title: trimmed,
    note: note.value.trim(),
    dueDate: dueDate.value,
    dueTime: dueDate.value ? dueTime.value : '',
    priority
  })
  emit('close')
}
</script>

<template>
  <div class="flip-item">
    <div
      class="task-card add-card"
      :class="isOpen ? 'is-expanded' : 'is-collapsed'"
    >
      <!-- Collapsed Trigger -->
      <div
        v-if="!isOpen"
        class="add-collapsed"
        role="button"
        tabindex="0"
        @click.stop="emit('open')"
        @keydown.enter="emit('open')"
      >
        <span class="add-collapsed-label">新增条目</span>
        <span class="add-plus-badge" aria-hidden="true">
          <UiIcon name="plus" :size="13" :stroke-width="2.6" />
        </span>
      </div>

      <!-- Expanded Creation Form -->
      <div class="expand-drawer" :class="{ 'open-drawer': isOpen }">
        <div class="drawer-inner">
          <div class="add-form-body">
            <input
              ref="titleInputRef"
              v-model="title"
              type="text"
              maxlength="80"
              placeholder="写下要做的事…"
              class="add-title-input"
              :class="{ 'shake-hint': shaking }"
              @animationend="shaking = false"
              @keydown.enter="submitWithPriority('medium')"
            />

            <DeadlineBar
              v-if="isOpen"
              :due-date="dueDate"
              :due-time="dueTime"
              @select-date="handleDateSelect"
              @select-time="handleTimeSelect"
            />

            <input
              v-model="note"
              type="text"
              maxlength="120"
              placeholder="备注"
              aria-label="备注"
              class="note-box"
            />

            <div class="priority-grid">
              <button
                v-for="item in PRIORITY_LIST"
                :key="item.id"
                type="button"
                class="priority-btn"
                :style="{
                  backgroundColor: item.bg,
                  borderColor: item.border,
                  color: item.meta
                }"
                @click="submitWithPriority(item.id)"
              >
                {{ item.label }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.add-card {
  background: rgba(255, 255, 255, 0.8);
  border-color: #d3e6df;
}

.add-card.is-expanded {
  background: #ffffff;
  border-color: #c7e0d7;
}

.add-collapsed {
  height: 40px;
  padding: 0 14px 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.add-collapsed-label {
  font-size: 13px;
  font-weight: 650;
  color: #5b857b;
}

.add-plus-badge {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #e1f2ec;
  color: #2f8773;
}

.add-form-body {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.add-title-input {
  width: 100%;
  min-width: 0;
  padding: 4px 2px;
  border: 0;
  border-bottom: 1.5px solid #cfe5dd;
  background: transparent;
  color: var(--ink);
  font-size: 14px;
  font-weight: 750;
  outline: none;
  transition: border-color 0.15s ease;
}

.add-title-input:focus {
  border-bottom-color: #62ae99;
  outline: none;
}

.note-box {
  width: 100%;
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

.priority-grid {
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
  transition: transform 0.14s ease, filter 0.14s ease;
}

.priority-btn:hover {
  filter: brightness(0.98);
}

.priority-btn:active {
  transform: scale(0.96);
}

@keyframes gentleShake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}

.shake-hint {
  animation: gentleShake 0.26s ease;
}
</style>

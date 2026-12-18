<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AddTaskCapsule from './components/AddTaskCapsule.vue'
import SettingsModal from './components/SettingsModal.vue'
import TaskCapsule from './components/TaskCapsule.vue'
import UiIcon from './components/UiIcon.vue'
import { useSettingsStore } from './stores/settingsStore'
import { useTodoStore, type NewTodoInput } from './stores/todoStore'
import type { TodoItem } from './types'
import {
  compareDone,
  compareNoDue,
  compareOverdue,
  compareToday,
  compareUpcoming,
  getTodoBucket
} from './utils/date'
import { captureFlipPositions, playFlipAnimation } from './utils/flip'

const ADD_CARD_KEY = '__add__'

const todoStore = useTodoStore()
const settingsStore = useSettingsStore()

const mainColumnRef = ref<HTMLElement | null>(null)
const expandedKey = ref<string | null>(null)
const settingsOpen = ref(false)
const nowTick = ref(Date.now())

let tickTimer: number | undefined

function refreshClock(): void {
  nowTick.value = Date.now()
}

function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    refreshClock()
  }
}

function handleDocumentPointerDown(event: PointerEvent): void {
  if (expandedKey.value === null || settingsOpen.value) return
  const target = event.target as HTMLElement | null
  if (!target) return
  if (target.closest('.task-card.is-expanded') || target.closest('.modal-backdrop')) return
  expandedKey.value = null
}

function handleDocumentKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && expandedKey.value !== null && !settingsOpen.value) {
    expandedKey.value = null
  }
}

watch(
  () => settingsStore.theme,
  (nextTheme) => {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', nextTheme === 'blue' ? '#f7fbff' : '#f5fbf8')
    }
  },
  { immediate: true }
)

onMounted(() => {
  void todoStore.load()
  tickTimer = window.setInterval(refreshClock, 30_000)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeyDown)
})

onBeforeUnmount(() => {
  if (tickTimer) window.clearInterval(tickTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeyDown)
})

const grouped = computed(() => {
  const now = new Date(nowTick.value)
  const overdue: TodoItem[] = []
  const today: TodoItem[] = []
  const upcoming: TodoItem[] = []
  const nodue: TodoItem[] = []
  const done: TodoItem[] = []

  for (const item of todoStore.todos) {
    const bucket = getTodoBucket(item, now)
    if (bucket === 'overdue') overdue.push(item)
    else if (bucket === 'today') today.push(item)
    else if (bucket === 'upcoming') upcoming.push(item)
    else if (bucket === 'nodue') nodue.push(item)
    else done.push(item)
  }

  overdue.sort(compareOverdue)
  today.sort(compareToday)
  upcoming.sort(compareUpcoming)
  nodue.sort(compareNoDue)
  done.sort(compareDone)

  return { overdue, today, upcoming, nodue, done }
})

async function withFlip(movedId: string | null, action: () => Promise<void> | void): Promise<void> {
  const firstTops = captureFlipPositions(mainColumnRef.value)
  await action()
  await nextTick()
  playFlipAnimation(mainColumnRef.value, firstTops, movedId)
}

function handleExpand(id: string): void {
  expandedKey.value = id
}

function handleAddOpen(): void {
  expandedKey.value = ADD_CARD_KEY
}

function handleAddClose(): void {
  if (expandedKey.value === ADD_CARD_KEY) {
    expandedKey.value = null
  }
}

async function handleCreateTodo(input: NewTodoInput): Promise<void> {
  await withFlip(null, async () => {
    await todoStore.addTodo(input)
  })
}

async function handleProgressChange(id: string, progress: number): Promise<void> {
  await todoStore.setProgress(id, progress)
}

async function handleUpdateFields(
  id: string,
  patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>,
  shouldFlip: boolean
): Promise<void> {
  if (!shouldFlip) {
    await todoStore.updateTodo(id, patch)
    return
  }
  await withFlip(id, async () => {
    await todoStore.updateTodo(id, patch)
  })
}

async function handleComplete(id: string): Promise<void> {
  if (expandedKey.value === id) expandedKey.value = null
  await withFlip(id, async () => {
    await todoStore.completeTodo(id)
  })
}

async function handleDiscard(id: string): Promise<void> {
  if (expandedKey.value === id) expandedKey.value = null
  await withFlip(id, async () => {
    await todoStore.discardOverdueTodo(id)
  })
}

async function handleRestore(id: string, nextProgress: number): Promise<void> {
  if (expandedKey.value === id) expandedKey.value = null
  await withFlip(id, async () => {
    await todoStore.restoreTodo(id, nextProgress)
  })
}

async function handleDelete(id: string): Promise<void> {
  if (expandedKey.value === id) expandedKey.value = null
  await withFlip(null, async () => {
    await todoStore.deleteTodo(id)
  })
}
</script>

<template>
  <div class="app-shell" :class="settingsStore.theme === 'blue' ? 'theme-blue' : 'theme-mint'">
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand-name">Todoko</div>
        <button
          type="button"
          class="icon-button"
          aria-label="打开设置"
          title="设置"
          @click="settingsOpen = true"
        >
          <UiIcon name="settings" :size="17" :stroke-width="2" />
        </button>
      </div>
    </header>

    <main class="main-scroll">
      <div ref="mainColumnRef" class="main-column">
        <!-- 1. 已过期 -->
        <section v-if="grouped.overdue.length > 0" class="section-group">
          <div class="flip-item section-divider">
            <span class="section-label" style="color: #7c798c">已过期</span>
            <div class="section-line" style="background: #e5e3ec" />
          </div>
          <div class="capsule-list">
            <TaskCapsule
              v-for="item in grouped.overdue"
              :key="item.id"
              :todo="item"
              :is-expanded="expandedKey === item.id"
              :now-tick="nowTick"
              @expand="handleExpand"
              @collapse="expandedKey = null"
              @update-progress="handleProgressChange"
              @update-fields="handleUpdateFields"
              @complete="handleComplete"
              @discard="handleDiscard"
              @restore="handleRestore"
              @delete="handleDelete"
            />
          </div>
        </section>

        <!-- 2. 今天 (始终显示，顶部内联新增条目胶囊) -->
        <section class="section-group">
          <div class="flip-item section-divider">
            <span class="section-label" style="color: #367d6e">今天</span>
            <div class="section-line" style="background: #d9eae4" />
          </div>
          <div class="capsule-list">
            <AddTaskCapsule
              :is-open="expandedKey === ADD_CARD_KEY"
              @open="handleAddOpen"
              @close="handleAddClose"
              @submit="handleCreateTodo"
            />
            <TaskCapsule
              v-for="item in grouped.today"
              :key="item.id"
              :todo="item"
              :is-expanded="expandedKey === item.id"
              :now-tick="nowTick"
              @expand="handleExpand"
              @collapse="expandedKey = null"
              @update-progress="handleProgressChange"
              @update-fields="handleUpdateFields"
              @complete="handleComplete"
              @discard="handleDiscard"
              @restore="handleRestore"
              @delete="handleDelete"
            />
          </div>
        </section>

        <!-- 3. 接下来 -->
        <section v-if="grouped.upcoming.length > 0" class="section-group">
          <div class="flip-item section-divider">
            <span class="section-label" style="color: #6e8683">接下来</span>
            <div class="section-line" style="background: #dfece7" />
          </div>
          <div class="capsule-list">
            <TaskCapsule
              v-for="item in grouped.upcoming"
              :key="item.id"
              :todo="item"
              :is-expanded="expandedKey === item.id"
              :now-tick="nowTick"
              @expand="handleExpand"
              @collapse="expandedKey = null"
              @update-progress="handleProgressChange"
              @update-fields="handleUpdateFields"
              @complete="handleComplete"
              @discard="handleDiscard"
              @restore="handleRestore"
              @delete="handleDelete"
            />
          </div>
        </section>

        <!-- 4. 无期限 -->
        <section v-if="grouped.nodue.length > 0" class="section-group">
          <div class="flip-item section-divider">
            <span class="section-label" style="color: #6e8683">无期限</span>
            <div class="section-line" style="background: #dfece7" />
          </div>
          <div class="capsule-list">
            <TaskCapsule
              v-for="item in grouped.nodue"
              :key="item.id"
              :todo="item"
              :is-expanded="expandedKey === item.id"
              :now-tick="nowTick"
              @expand="handleExpand"
              @collapse="expandedKey = null"
              @update-progress="handleProgressChange"
              @update-fields="handleUpdateFields"
              @complete="handleComplete"
              @discard="handleDiscard"
              @restore="handleRestore"
              @delete="handleDelete"
            />
          </div>
        </section>

        <!-- 5. 已完成 -->
        <section v-if="grouped.done.length > 0" class="section-group">
          <div class="flip-item section-divider">
            <span class="section-label" style="color: #94a8a4">已完成</span>
            <div class="section-line" style="background: #e2ece9" />
          </div>
          <div class="capsule-list">
            <TaskCapsule
              v-for="item in grouped.done"
              :key="item.id"
              :todo="item"
              :is-expanded="expandedKey === item.id"
              :now-tick="nowTick"
              @expand="handleExpand"
              @collapse="expandedKey = null"
              @update-progress="handleProgressChange"
              @update-fields="handleUpdateFields"
              @complete="handleComplete"
              @discard="handleDiscard"
              @restore="handleRestore"
              @delete="handleDelete"
            />
          </div>
        </section>
      </div>
    </main>

    <SettingsModal :open="settingsOpen" @close="settingsOpen = false" />
  </div>
</template>

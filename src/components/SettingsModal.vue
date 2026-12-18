<script setup lang="ts">
import { computed, ref } from 'vue'
import { checkForUpdates as fetchLatestApp } from '../pwa'
import { useSettingsStore } from '../stores/settingsStore'
import { useTodoStore } from '../stores/todoStore'
import { createBackup, createCsv, createMarkdown, parseBackup } from '../utils/backup'
import { diffDays, formatShortMd, getEndOfMonth, resolvePeriodEndDate, toYmd } from '../utils/date'
import type { DeadlinePreset, PeriodUnit } from '../types'
import UiIcon from './UiIcon.vue'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const settingsStore = useSettingsStore()
const todoStore = useTodoStore()

const fileInput = ref<HTMLInputElement | null>(null)
const customMode = ref<'duration' | 'periodEnd' | 'fixedDate'>('duration')
const customAlias = ref('')
const customDays = ref(3)
const customPeriodUnit = ref<PeriodUnit>('week')
const customPeriodCount = ref(1)
const customDate = ref(getEndOfMonth(toYmd()))
const presetError = ref('')
const statusMessage = ref('')
const isError = ref(false)
const isCheckingUpdate = ref(false)

const appVersion = __APP_VERSION__
const commitHash = __COMMIT_HASH__
const buildTime = __BUILD_TIME__

const periodEndDiffDays = computed(() => {
  const todayYmd = toYmd()
  const count = Math.max(1, Math.round(Number(customPeriodCount.value) || 1))
  const target = resolvePeriodEndDate(customPeriodUnit.value, count, todayYmd)
  return diffDays(todayYmd, target)
})

const periodEndTooFar = computed(
  () => customMode.value === 'periodEnd' && periodEndDiffDays.value >= 180
)

function presetBadge(preset: DeadlinePreset): { text: string; passed: boolean } {
  const todayYmd = toYmd()
  if (preset.type === 'periodEnd') {
    const unit = preset.periodUnit ?? 'week'
    const count = preset.periodCount ?? 1
    if (unit === 'week') {
      return { text: count === 1 ? '本周日' : `第${count}周末`, passed: false }
    }
    return { text: count === 1 ? '本月底' : `第${count}月底`, passed: false }
  }
  if ((preset.type as string) === 'thisWeek') return { text: '本周日', passed: false }
  if (preset.type === 'duration') {
    const d = preset.days ?? 0
    return { text: d === 0 ? '当天' : `+${d}天`, passed: false }
  }
  const date = preset.date ?? todayYmd
  return { text: formatShortMd(date), passed: date < todayYmd }
}

function addCustomPreset(): void {
  presetError.value = ''
  const alias = customAlias.value.trim()
  if (!alias) {
    presetError.value = '请输入显示名称'
    return
  }
  if (customMode.value === 'duration') {
    const days = Math.max(1, Math.min(180, Math.round(Number(customDays.value) || 1)))
    settingsStore.addPreset({ label: alias, type: 'duration', days })
  } else if (customMode.value === 'periodEnd') {
    const count = Math.max(1, Math.round(Number(customPeriodCount.value) || 1))
    const todayYmd = toYmd()
    const target = resolvePeriodEndDate(customPeriodUnit.value, count, todayYmd)
    if (diffDays(todayYmd, target) >= 180) {
      presetError.value = '周期末尾距今需小于 180 天'
      return
    }
    settingsStore.addPreset({
      label: alias,
      type: 'periodEnd',
      periodUnit: customPeriodUnit.value,
      periodCount: count
    })
  } else {
    if (!customDate.value) return
    settingsStore.addPreset({ label: alias, type: 'fixedDate', date: customDate.value })
  }
  customAlias.value = ''
}

function download(content: BlobPart, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function exportJson(): void {
  const payload = createBackup(todoStore.todos, settingsStore.deadlinePresets, settingsStore.theme)
  download(JSON.stringify(payload, null, 2), `todoko-backup-${toYmd()}.json`, 'application/json')
  isError.value = false
  statusMessage.value = '已导出 JSON 备份'
}

function openFilePicker(): void {
  fileInput.value?.click()
}

async function importJson(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    const payload = parseBackup(await file.text())
    if (
      todoStore.todos.length > 0 &&
      !window.confirm(`恢复备份会替换当前 ${todoStore.todos.length} 条记录，确定继续吗？`)
    ) {
      return
    }
    await todoStore.replaceTodos(payload.todos)
    settingsStore.replaceSettings(payload.deadlinePresets, payload.theme)
    isError.value = false
    statusMessage.value = `已恢复 ${payload.todos.length} 条待办`
  } catch (err) {
    isError.value = true
    statusMessage.value = err instanceof Error ? err.message : '导入失败，请检查备份文件'
  }
}

function exportCsv(): void {
  download(createCsv(todoStore.todos), `todoko-todos-${toYmd()}.csv`, 'text/csv;charset=utf-8')
}

function exportMarkdown(): void {
  download(createMarkdown(todoStore.todos), `todoko-todos-${toYmd()}.md`, 'text/markdown;charset=utf-8')
}

async function clearArchived(): Promise<void> {
  const count = todoStore.todos.filter((t) => t.status !== 'active').length
  if (count === 0) return
  if (!window.confirm(`确定清理底部全部 ${count} 条已完成/已过期归档记录吗？`)) return
  await todoStore.clearArchived()
}

async function checkForUpdates(): Promise<void> {
  if (isCheckingUpdate.value) return
  isCheckingUpdate.value = true
  statusMessage.value = ''
  try {
    await fetchLatestApp()
    isError.value = false
    statusMessage.value = '已检查更新，若有新版本将自动应用'
  } catch (err) {
    isError.value = true
    statusMessage.value = err instanceof Error ? err.message : '检查更新失败'
  } finally {
    isCheckingUpdate.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="open" class="modal-backdrop" @click.self="emit('close')">
        <section class="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div class="modal-header">
            <h2 id="settings-title" class="modal-title">设置</h2>
            <button type="button" class="icon-button" aria-label="关闭设置" @click="emit('close')">
              <UiIcon name="close" :size="17" :stroke-width="2.2" />
            </button>
          </div>

          <div class="settings-list">
            <!-- 1. 期限快捷栏管理 -->
            <section class="setting-card">
              <div class="setting-head">
                <span class="setting-icon"><UiIcon name="calendar" :size="18" /></span>
                <div class="setting-copy">
                  <h3 class="setting-title">期限快捷栏</h3>
                  <p class="setting-desc">可删除、添加固定时长、周期末尾或固定日期，或恢复默认</p>
                </div>
                <button type="button" class="restore-btn" @click="settingsStore.restoreDefaultPresets">恢复默认</button>
              </div>

              <div class="preset-list">
                <div v-if="settingsStore.deadlinePresets.length === 0" class="preset-empty">
                  已清空，可添加或点击「恢复默认」
                </div>
                <div v-for="preset in settingsStore.deadlinePresets" :key="preset.id" class="preset-row">
                  <div class="preset-info">
                    <span class="preset-label">{{ preset.label }}</span>
                    <span
                      class="preset-badge"
                      :class="{ passed: presetBadge(preset).passed }"
                    >
                      {{ presetBadge(preset).text }}{{ presetBadge(preset).passed ? ' 已过' : '' }}
                    </span>
                  </div>
                  <button
                    type="button"
                    class="preset-delete"
                    @click="settingsStore.removePreset(preset.id)"
                  >
                    删除
                  </button>
                </div>
              </div>

              <div class="preset-add-box">
                <div class="mode-pills">
                  <button
                    type="button"
                    class="mode-pill"
                    :class="{ active: customMode === 'duration' }"
                    @click="customMode = 'duration'; presetError = ''"
                  >
                    固定时长
                  </button>
                  <button
                    type="button"
                    class="mode-pill"
                    :class="{ active: customMode === 'periodEnd' }"
                    @click="customMode = 'periodEnd'; presetError = ''"
                  >
                    周期末尾
                  </button>
                  <button
                    type="button"
                    class="mode-pill"
                    :class="{ active: customMode === 'fixedDate' }"
                    @click="customMode = 'fixedDate'; presetError = ''"
                  >
                    固定日期
                  </button>
                </div>
                <div class="preset-add-inputs">
                  <input
                    v-model="customAlias"
                    type="text"
                    maxlength="10"
                    placeholder="显示名称"
                    class="setting-input"
                  />
                  <div v-if="customMode === 'duration'" class="days-input-wrap">
                    <input
                      v-model.number="customDays"
                      type="number"
                      min="1"
                      max="180"
                      class="setting-input"
                    />
                    <span class="days-unit">天</span>
                  </div>
                  <div v-else-if="customMode === 'periodEnd'" class="days-input-wrap">
                    <input
                      v-model.number="customPeriodCount"
                      type="number"
                      min="1"
                      max="30"
                      class="setting-input"
                    />
                    <select v-model="customPeriodUnit" class="setting-input period-unit-select" aria-label="周期单位">
                      <option value="week">周</option>
                      <option value="month">月</option>
                    </select>
                  </div>
                  <input
                    v-else
                    v-model="customDate"
                    type="date"
                    class="setting-input"
                  />
                </div>
                <p v-if="presetError || periodEndTooFar" class="preset-error">
                  {{ presetError || '周期末尾距今需小于 180 天' }}
                </p>
                <div class="preset-add-actions">
                  <button
                    type="button"
                    class="primary-button"
                    :disabled="periodEndTooFar"
                    @click="addCustomPreset"
                  >
                    添加到快捷栏
                  </button>
                </div>
              </div>
            </section>

            <!-- 2. 界面底色 -->
            <section class="setting-card">
              <div class="setting-head">
                <span class="setting-icon"><UiIcon name="palette" :size="18" /></span>
                <div class="setting-copy">
                  <h3 class="setting-title">界面底色</h3>
                  <p class="setting-desc">切换低饱和浅薄荷绿或 Moneko 同款冰蓝</p>
                </div>
              </div>
              <div class="setting-actions">
                <button
                  type="button"
                  class="theme-chip"
                  :class="{ active: settingsStore.theme === 'mint' }"
                  @click="settingsStore.setTheme('mint')"
                >
                  <span class="theme-dot mint" />
                  <span>浅薄荷绿</span>
                </button>
                <button
                  type="button"
                  class="theme-chip"
                  :class="{ active: settingsStore.theme === 'blue' }"
                  @click="settingsStore.setTheme('blue')"
                >
                  <span class="theme-dot blue" />
                  <span>Moneko 冰蓝</span>
                </button>
              </div>
            </section>

            <!-- 3. 备份与恢复 -->
            <section class="setting-card">
              <div class="setting-head">
                <span class="setting-icon"><UiIcon name="disk" :size="18" /></span>
                <div class="setting-copy">
                  <h3 class="setting-title">备份与恢复</h3>
                  <p class="setting-desc">JSON 备份包含全部待办、期限快捷栏与主题偏好</p>
                </div>
              </div>
              <div class="setting-actions">
                <button type="button" class="primary-button" @click="exportJson">导出 JSON</button>
                <button type="button" class="secondary-button" @click="openFilePicker">恢复 JSON</button>
                <input ref="fileInput" type="file" accept="application/json,.json" class="sr-only" @change="importJson" />
              </div>
            </section>

            <!-- 4. 导出清单与清理 -->
            <section class="setting-card">
              <div class="setting-head">
                <span class="setting-icon"><UiIcon name="file-spreadsheet" :size="18" /></span>
                <div class="setting-copy">
                  <h3 class="setting-title">导出与清理</h3>
                  <p class="setting-desc">导出 CSV / Markdown 清单，或清空底部已完成区域的条目，包含已完成和已过期丢弃项。</p>
                </div>
              </div>
              <div class="setting-actions">
                <button type="button" class="secondary-button" @click="exportCsv">导出 CSV</button>
                <button type="button" class="secondary-button" @click="exportMarkdown">导出 Markdown</button>
                <button type="button" class="danger-button" @click="clearArchived">清理</button>
              </div>
            </section>

            <!-- 5. 离线优先与提醒 -->
            <section class="setting-card">
              <div class="setting-head">
                <span class="setting-icon"><UiIcon name="cloud-off" :size="18" /></span>
                <div class="setting-copy">
                  <h3 class="setting-title">离线优先</h3>
                  <p class="setting-desc">没有账号系统与云端服务器，所有数据保存在本机 IndexedDB，建议定期导出 JSON 备份。</p>
                </div>
              </div>
            </section>

            <!-- 6. 版本与检查更新 -->
            <section class="setting-card">
              <div class="setting-head">
                <span class="setting-icon"><UiIcon name="info" :size="18" /></span>
                <div class="setting-copy">
                  <h3 class="setting-title version-title">
                    <span>版本</span>
                    <span v-if="commitHash" class="commit-badge">{{ commitHash }}</span>
                  </h3>
                  <p class="setting-desc">v{{ appVersion }} - {{ buildTime }}</p>
                </div>
                <button
                  type="button"
                  class="secondary-button"
                  :disabled="isCheckingUpdate"
                  @click="checkForUpdates"
                >
                  {{ isCheckingUpdate ? '检查中...' : '检查更新' }}
                </button>
              </div>
              <p v-if="statusMessage" class="status-msg" :class="{ error: isError }">{{ statusMessage }}</p>
            </section>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.settings-list {
  display: grid;
  gap: 12px;
}

.setting-card {
  padding: 14px;
  border-radius: 18px;
  border: 1px solid #e3eee9;
  background: #fbfdfc;
}

.setting-head {
  display: flex;
  align-items: center;
  gap: 11px;
}

.setting-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: #ebf5f1;
  color: #4d7d72;
  flex-shrink: 0;
}

.setting-copy {
  flex: 1;
  min-width: 0;
}

.setting-title {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  color: var(--ink);
}

.setting-desc {
  margin: 3px 0 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--muted);
}

.restore-btn {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: #4d776d;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  transition: all 0.15s ease;
}

.restore-btn:hover {
  border-color: #b7ddd0;
  background: #f8fcfa;
}

.preset-list {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 180px;
  overflow-y: auto;
}

.preset-empty {
  padding: 10px;
  text-align: center;
  font-size: 11.5px;
  color: var(--muted);
}

.preset-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 12px;
  border: 1px solid #e3eee9;
  background: #ffffff;
}

.preset-info {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.preset-label {
  font-size: 12.5px;
  font-weight: 750;
  color: var(--ink);
}

.preset-badge {
  padding: 2px 7px;
  border-radius: 999px;
  background: #edf6f2;
  color: #4a7a6f;
  font-size: 10.5px;
  font-weight: 650;
}

.preset-badge.passed {
  background: #f6f6fa;
  color: #7a778a;
}

.preset-delete {
  padding: 3px 9px;
  border: 1px solid #f2d8dd;
  border-radius: 999px;
  background: #fdf5f6;
  color: var(--danger);
  font-size: 11px;
  font-weight: 750;
}

.preset-add-box {
  margin-top: 10px;
  padding: 11px;
  border-radius: 14px;
  border: 1px solid #dfece7;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mode-pills {
  display: flex;
  gap: 6px;
}

.mode-pill {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: #4d776d;
  font-size: 11.5px;
  font-weight: 700;
  transition: all 0.15s ease;
}

.mode-pill:hover {
  border-color: #b7ddd0;
  background: #f8fcfa;
}

.mode-pill.active {
  background: #e2f2ec;
  border-color: #a7d3c4;
  color: #2f6b5e;
}

.preset-add-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.setting-input {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid #dfece7;
  background: #fafdfc;
  color: var(--ink);
  font-size: 12px;
  outline: none;
}

.days-input-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
}

.days-unit {
  font-size: 12px;
  color: var(--muted);
  flex-shrink: 0;
}

.period-unit-select {
  width: 64px;
  flex-shrink: 0;
}

.preset-error {
  margin: 0;
  font-size: 11.5px;
  font-weight: 650;
  color: var(--danger);
}

.preset-add-actions {
  display: flex;
  justify-content: flex-end;
}

.setting-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.theme-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #ffffff;
  color: #4d776d;
  font-size: 12px;
  font-weight: 750;
  transition: all 0.15s ease;
}

.theme-chip:hover {
  border-color: #b7ddd0;
  background: #f8fcfa;
}

.theme-chip.active {
  background: #e2f2ec;
  border-color: #a7d3c4;
  color: #2f6b5e;
}

.theme-dot {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.08);
}

.theme-dot.mint {
  background: #e0f4ec;
}

.theme-dot.blue {
  background: #dceefb;
}

.version-title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.commit-badge {
  padding: 1px 6px;
  border-radius: 6px;
  background: #ebf5f1;
  color: #4a7a6f;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
}

.status-msg {
  margin: 10px 0 0;
  font-size: 12px;
  font-weight: 650;
  color: #25695a;
}

.status-msg.error {
  color: var(--danger);
}
</style>

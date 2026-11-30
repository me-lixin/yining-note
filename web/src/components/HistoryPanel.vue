<script setup lang="ts">
import { computed, inject, onMounted, ref, watch } from 'vue'
import * as versionsApi from '@/api/versions'
import type { NoteVersion, NoteVersionSummary } from '@/api/versions'
import { useWorkspaceStore } from '@/stores/workspace'
import { showToast } from '@/lib/toast'
import { parseApiDate } from '@/lib/datetime'

type ShellFocus = {
  enterFocus: () => { side: boolean; list: boolean }
  exitFocus: (prev: { side: boolean; list: boolean }) => void
}

const workspace = useWorkspaceStore()
const shell = inject<ShellFocus>('shellFocus')
const versions = ref<NoteVersionSummary[]>([])
const loading = ref(false)
let prevRails: { side: boolean; list: boolean } | null = null

type DayGroup = { label: string; items: NoteVersionSummary[] }

function dayLabel(iso: string): string {
  const d = parseApiDate(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startThat = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = Math.round((startToday - startThat) / 86400000)
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function formatTime(iso: string): string {
  const d = parseApiDate(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const groups = computed<DayGroup[]>(() => {
  const map = new Map<string, NoteVersionSummary[]>()
  for (const v of versions.value) {
    const label = dayLabel(v.created_at)
    const list = map.get(label) ?? []
    list.push(v)
    map.set(label, list)
  }
  return [...map.entries()].map(([label, items]) => ({ label, items }))
})

async function load() {
  const note = workspace.currentNote
  if (!note || workspace.inTrash) {
    versions.value = []
    workspace.setViewingVersion(null)
    return
  }
  loading.value = true
  try {
    versions.value = await versionsApi.listVersions(note.id)
  } catch (e) {
    showToast({ title: '加载失败', message: e instanceof Error ? e.message : '加载历史失败' })
  } finally {
    loading.value = false
  }
}

async function select(v: NoteVersionSummary) {
  const note = workspace.currentNote
  if (!note) return
  try {
    const full = await versionsApi.getVersion(note.id, v.id)
    workspace.setViewingVersion(full)
  } catch (e) {
    showToast({ title: '加载失败', message: e instanceof Error ? e.message : '加载版本失败' })
  }
}

async function onRestore(ver: NoteVersion) {
  const note = workspace.currentNote
  if (!note) return
  const { confirmDialog } = await import('@/lib/confirm')
  const ok = await confirmDialog({
    title: '恢复历史版本',
    message: '恢复后，当前内容会保存为一条新的历史记录。',
    confirmLabel: '恢复',
    cancelLabel: '取消',
  })
  if (!ok) return
  try {
    await workspace.flushSave()
    const restored = await versionsApi.restoreVersion(note.id, ver.id)
    workspace.applyServerNote({
      id: restored.id,
      title: restored.title,
      content: restored.content,
      version: restored.version,
    })
    const cur = workspace.currentNote
    if (cur) {
      workspace.currentNote = {
        ...cur,
        title: restored.title,
        content: restored.content,
        version: restored.version,
      }
    }
    workspace.setViewingVersion(null)
    workspace.setHistoryOpen(false)
    showToast({ title: '已恢复', message: '已恢复到所选历史版本' })
    await load()
  } catch (e) {
    showToast({ title: '恢复失败', message: e instanceof Error ? e.message : '恢复失败' })
  }
}

onMounted(load)
watch(() => workspace.currentNote?.id, load)
watch(
  () => workspace.historyOpen,
  (open) => {
    if (open) {
      void load()
      if (shell && prevRails === null) {
        prevRails = shell.enterFocus()
      }
    } else {
      workspace.setViewingVersion(null)
      if (shell && prevRails) {
        shell.exitFocus(prevRails)
        prevRails = null
      }
    }
  },
)
</script>

<template>
  <aside v-if="workspace.historyOpen" class="hist">
    <div class="hist-head">历史版本</div>
    <p v-if="loading" class="hist-empty">加载中…</p>
    <p v-else-if="!versions.length" class="hist-empty">暂无历史版本</p>
    <div v-else class="hist-list">
      <template v-for="g in groups" :key="g.label">
        <div class="hist-day">{{ g.label }}</div>
        <button
          v-for="(v, idx) in g.items"
          :key="v.id"
          type="button"
          class="hist-row"
          :class="{ 'is-sel': workspace.viewingVersion?.id === v.id }"
          @click="select(v)"
        >
          <time>{{ formatTime(v.created_at) }}</time>
          <span v-if="g === groups[0] && idx === 0" class="tag">当前</span>
          <span class="n">{{ v.title.trim() || '无标题' }}</span>
        </button>
      </template>
    </div>
    <div v-if="workspace.viewingVersion" class="hist-actions">
      <button type="button" class="btn primary" @click="onRestore(workspace.viewingVersion)">
        恢复此版本
      </button>
    </div>
    <div class="hist-foot">保存时自动保留历史</div>
  </aside>
</template>

<style scoped>
.hist {
  width: 288px;
  flex: none;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--line);
  background: var(--bg-list);
  min-height: 0;
}

.hist-head {
  display: flex;
  align-items: center;
  height: 48px;
  padding: 0 16px;
  font-family: var(--font-title);
  font-size: 15px;
  font-weight: var(--title-weight);
}

.hist-list {
  flex: 1;
  overflow: auto;
  padding: 0 8px 8px;
  min-height: 0;
}

.hist-day {
  padding: 12px 8px 4px;
  font-size: 12px;
  color: var(--text-3);
  letter-spacing: 0.08em;
}

.hist-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 36px;
  padding: 0 8px;
  border-radius: var(--radius);
  text-align: left;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.hist-row:hover {
  background: var(--hover);
}

.hist-row.is-sel {
  background: var(--sel);
  font-weight: 500;
}

.hist-row time {
  font-family: var(--font-meta);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--text-2);
  flex: none;
}

.tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 500;
}

.hist-row .n {
  margin-left: auto;
  font-family: var(--font-meta);
  font-size: 12px;
  color: var(--text-3);
  font-weight: 400;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 40%;
}

.hist-actions {
  padding: 10px 12px;
  border-top: 1px solid var(--line);
}

.hist-empty {
  padding: 16px;
  color: var(--text-3);
  font-size: 13px;
}

.hist-foot {
  padding: 10px 16px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--text-3);
}
</style>

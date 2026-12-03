<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useWorkspaceStore } from '@/stores/workspace'
import type { NoteListItem } from '@/api/notes'
import type { TrashListItem } from '@/api/trash'
import { showToast } from '@/lib/toast'
import { parseApiDate } from '@/lib/datetime'
import { placeFixedMenu, refineFixedMenu } from '@/lib/placePop'
import FolderMovePicker from './FolderMovePicker.vue'
import SharePanel from './SharePanel.vue'
import UiIcon from './UiIcon.vue'

const workspace = useWorkspaceStore()
const batchMode = ref(false)
const selected = ref<Set<string>>(new Set())

/** Fixed popover: batch move or single-note actions */
type PopState =
  | null
  | { kind: 'batch-move'; top: number; left: number }
  | { kind: 'row'; noteId: string; top: number; left: number }
  | { kind: 'row-move'; noteId: string; top: number; left: number }
  | { kind: 'row-share'; noteId: string; top: number; left: number }

const pop = ref<PopState>(null)

const selectedCount = computed(() => selected.value.size)
const allSelected = computed(
  () =>
    workspace.listItems.length > 0 &&
    workspace.listItems.every((n) => selected.value.has(n.id)),
)
const showBatchEntry = computed(
  () => !workspace.inTrash && !workspace.loadingNotes && workspace.listItems.length > 0,
)

watch(
  () => workspace.scope,
  () => {
    batchMode.value = false
    selected.value = new Set()
    pop.value = null
  },
)

watch(
  () => workspace.listItems.length,
  (n) => {
    if (n === 0 && batchMode.value) {
      batchMode.value = false
      selected.value = new Set()
      pop.value = null
    }
  },
)

function closePop() {
  pop.value = null
}

function onDocPointer(e: PointerEvent) {
  const t = e.target as HTMLElement | null
  if (!t?.closest('.note-pop') && !t?.closest('.batch-btn') && !t?.closest('.row-more')) {
    closePop()
  }
}

onMounted(() => document.addEventListener('pointerdown', onDocPointer))
onUnmounted(() => document.removeEventListener('pointerdown', onDocPointer))

function placePop(el: HTMLElement, estHeight = 160) {
  return placeFixedMenu(el, { width: 220, estHeight, align: 'right' })
}

async function refinePop(anchor: HTMLElement) {
  await nextTick()
  const menu = document.querySelector('.note-pop') as HTMLElement | null
  const cur = pop.value
  if (!menu || !cur) return
  const next = refineFixedMenu({ top: cur.top, left: cur.left }, menu, anchor)
  if (next.top === cur.top && next.left === cur.left) return
  pop.value = { ...cur, ...next }
}

function displayTitle(note: NoteListItem): string {
  const title = note.title.trim()
  if (title) return title
  const excerpt = note.excerpt.trim()
  if (excerpt) return excerpt.split('\n')[0]!.slice(0, 40)
  return '无标题'
}

function formatUpdated(iso: string): string {
  const d = parseApiDate(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return `今天 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function daysLeft(deletedAt: string): { text: string; soon: boolean } {
  const deleted = parseApiDate(deletedAt).getTime()
  const expire = deleted + 30 * 24 * 60 * 60 * 1000
  const left = Math.max(0, Math.ceil((expire - Date.now()) / (24 * 60 * 60 * 1000)))
  return { text: `剩余 ${left} 天`, soon: left <= 3 }
}

async function onCreateNote() {
  try {
    await workspace.createNote()
  } catch (e) {
    showToast({ title: '创建失败', message: e instanceof Error ? e.message : '创建失败' })
  }
}

async function onEmptyTrash() {
  const { confirmDialog } = await import('@/lib/confirm')
  const ok = await confirmDialog({
    title: '清空回收站',
    message: '将永久删除回收站中的全部笔记，此操作不可恢复。',
    confirmLabel: '清空',
    cancelLabel: '取消',
    danger: true,
  })
  if (!ok) return
  try {
    await workspace.emptyTrash()
    showToast({ message: '回收站已清空' })
  } catch (e) {
    showToast({ title: '清空失败', message: e instanceof Error ? e.message : '清空失败' })
  }
}

function enterBatch() {
  batchMode.value = true
  selected.value = new Set()
  closePop()
}

function exitBatch() {
  batchMode.value = false
  selected.value = new Set()
  closePop()
}

function toggleOne(id: string, e?: Event) {
  e?.stopPropagation()
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selected.value = next
}

function toggleAll() {
  if (allSelected.value) {
    selected.value = new Set()
  } else {
    selected.value = new Set(workspace.listItems.map((n) => n.id))
  }
}

function onRowClick(id: string) {
  if (batchMode.value) {
    toggleOne(id)
    return
  }
  void workspace.selectNote(id)
}

function openBatchMove(e: MouseEvent) {
  e.stopPropagation()
  if (!selectedCount.value) return
  if (pop.value?.kind === 'batch-move') {
    closePop()
    return
  }
  const anchor = e.currentTarget as HTMLElement
  const { top, left } = placePop(anchor, 280)
  pop.value = { kind: 'batch-move', top, left }
  void refinePop(anchor)
}

function openRowMenu(noteId: string, e: MouseEvent) {
  e.stopPropagation()
  e.preventDefault()
  if (pop.value?.kind === 'row' && pop.value.noteId === noteId) {
    closePop()
    return
  }
  const anchor = e.currentTarget as HTMLElement
  const { top, left } = placePop(anchor, 160)
  pop.value = { kind: 'row', noteId, top, left }
  void refinePop(anchor)
}

function openRowMove(noteId: string, e: MouseEvent) {
  e.stopPropagation()
  const anchor = e.currentTarget as HTMLElement
  const { top, left } = placePop(anchor, 280)
  pop.value = { kind: 'row-move', noteId, top, left }
  void refinePop(anchor)
}

function openRowShare(noteId: string, e: MouseEvent) {
  e.stopPropagation()
  const anchor = e.currentTarget as HTMLElement
  const { top, left } = placePop(anchor, 320)
  pop.value = { kind: 'row-share', noteId, top, left }
  void refinePop(anchor)
}

async function onBatchTrash() {
  const ids = [...selected.value]
  if (!ids.length) return
  try {
    await workspace.batchMoveToTrash(ids)
    exitBatch()
    showToast({
      message:
        ids.length === 1
          ? '该笔记已移到回收站'
          : `已将 ${ids.length} 篇笔记移到回收站`,
    })
  } catch (e) {
    showToast({ title: '删除失败', message: e instanceof Error ? e.message : '删除失败' })
  }
}

async function onBatchMove(folderId: string | null) {
  const ids = [...selected.value]
  if (!ids.length) return
  closePop()
  try {
    await workspace.batchMoveToFolder(ids, folderId)
    exitBatch()
    showToast({ message: `已移动 ${ids.length} 篇` })
  } catch (e) {
    showToast({ title: '移动失败', message: e instanceof Error ? e.message : '移动失败' })
  }
}

async function onRowTrash(noteId: string) {
  closePop()
  try {
    await workspace.batchMoveToTrash([noteId])
    showToast({ message: '该笔记已移到回收站' })
  } catch (e) {
    showToast({ title: '删除失败', message: e instanceof Error ? e.message : '删除失败' })
  }
}

async function onRowMove(noteId: string, folderId: string | null) {
  closePop()
  try {
    await workspace.batchMoveToFolder([noteId], folderId)
    showToast({ message: '已移动' })
  } catch (e) {
    showToast({ title: '移动失败', message: e instanceof Error ? e.message : '移动失败' })
  }
}
</script>

<template>
  <section class="list">
    <div class="list-inner">
      <header v-if="!batchMode" class="list-head">
        <h2>{{ workspace.scopeLabel }}</h2>
        <span class="sub">{{ workspace.listItems.length }} 篇</span>
        <template v-if="!workspace.inTrash">
          <button
            v-if="showBatchEntry"
            type="button"
            class="icon-btn"
            title="批量操作"
            @click="enterBatch"
          >
            <UiIcon name="more" />
          </button>
          <button
            type="button"
            class="icon-btn"
            title="新建笔记"
            @click="onCreateNote"
          >
            <UiIcon name="plus" />
          </button>
        </template>
        <button
          v-else
          type="button"
          class="btn"
          style="margin-left: auto"
          @click="onEmptyTrash"
        >
          清空
        </button>
      </header>

      <header v-else class="batch-head">
        <label class="check-all" title="全选">
          <input type="checkbox" :checked="allSelected" @change="toggleAll" />
        </label>
        <span class="batch-title">
          {{ selectedCount ? `已选 ${selectedCount} 篇` : '选择笔记' }}
        </span>
        <div class="batch-actions">
          <button
            type="button"
            class="batch-btn"
            :disabled="!selectedCount"
            :class="{ 'is-on': pop?.kind === 'batch-move' }"
            @click="openBatchMove"
          >
            移动
          </button>
          <button
            type="button"
            class="batch-btn danger"
            :disabled="!selectedCount"
            @click="onBatchTrash"
          >
            删除
          </button>
          <button type="button" class="batch-btn ghost" @click="exitBatch">取消</button>
        </div>
      </header>

      <p v-if="workspace.inTrash" class="list-hint">删除的笔记保留 30 天，到期自动清除</p>

      <p v-if="workspace.loadingNotes" class="list-empty muted">加载中…</p>
      <div v-else-if="!workspace.listItems.length" class="list-empty">
        <p>{{ workspace.inTrash ? '回收站是空的' : '这个文件夹还没有笔记' }}</p>
        <button
          v-if="!workspace.inTrash"
          type="button"
          class="btn primary"
          @click="onCreateNote"
        >
          新建笔记
        </button>
      </div>
      <ul v-else class="notes">
        <li
          v-for="note in workspace.listItems"
          :key="note.id"
          class="note"
          :class="{
            'is-active': !batchMode && workspace.currentNote?.id === note.id,
            'is-checked': batchMode && selected.has(note.id),
            'is-batch': batchMode,
            'is-menu': pop && 'noteId' in pop && pop.noteId === note.id,
          }"
          @click="onRowClick(note.id)"
        >
          <input
            v-if="batchMode"
            type="checkbox"
            class="note-check"
            :checked="selected.has(note.id)"
            @click="toggleOne(note.id, $event)"
          />
          <div class="note-body">
            <div class="note-top">
              <h3>{{ displayTitle(note) }}</h3>
              <button
                v-if="!batchMode && !workspace.inTrash"
                type="button"
                class="icon-btn sm row-more"
                title="更多"
                @click="openRowMenu(note.id, $event)"
              >
                <UiIcon name="more" />
              </button>
            </div>
            <p v-if="note.excerpt">{{ note.excerpt }}</p>
            <time v-if="workspace.inTrash">
              {{ formatUpdated((note as TrashListItem).deleted_at) }}删除 ·
              <span
                class="left"
                :class="{ soon: daysLeft((note as TrashListItem).deleted_at).soon }"
              >{{ daysLeft((note as TrashListItem).deleted_at).text }}</span>
            </time>
            <time v-else>{{ formatUpdated(note.updated_at) }}</time>
          </div>
        </li>
      </ul>
    </div>

    <!-- Fixed popovers (escape overflow:hidden) -->
    <div
      v-if="pop?.kind === 'batch-move'"
      class="pop note-pop"
      role="menu"
      :style="{ top: `${pop.top}px`, left: `${pop.left}px` }"
    >
      <FolderMovePicker :folders="workspace.folders" @select="onBatchMove" />
    </div>

    <div
      v-if="pop?.kind === 'row'"
      class="pop note-pop"
      role="menu"
      :style="{ top: `${pop.top}px`, left: `${pop.left}px` }"
    >
      <button type="button" class="pop-item" @click="openRowShare(pop.noteId, $event)">
        <UiIcon name="share" />
        分享…
      </button>
      <button type="button" class="pop-item" @click="openRowMove(pop.noteId, $event)">
        <UiIcon name="folder" />
        移动到…
      </button>
      <div class="pop-sep" />
      <button type="button" class="pop-item danger" @click="onRowTrash(pop.noteId)">
        <UiIcon name="trash" />
        移到回收站
      </button>
    </div>

    <div
      v-if="pop?.kind === 'row-move'"
      class="pop note-pop"
      role="menu"
      :style="{ top: `${pop.top}px`, left: `${pop.left}px` }"
    >
      <FolderMovePicker
        :folders="workspace.folders"
        @select="(id) => onRowMove(pop.noteId, id)"
      />
    </div>

    <div
      v-if="pop?.kind === 'row-share'"
      class="pop note-pop"
      role="menu"
      :style="{ top: `${pop.top}px`, left: `${pop.left}px` }"
    >
      <SharePanel :note-id="pop.noteId" @done="closePop" />
    </div>
  </section>
</template>

<style scoped>
.list {
  position: relative;
  background: color-mix(in srgb, var(--bg-list) 92%, transparent);
  border-left: 1px solid var(--line);
  border-right: 1px solid var(--line);
  min-width: 0;
  overflow: hidden;
}

.list-inner {
  width: 303px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

@media (max-width: 767px) {
  .list {
    border-left: 0;
    border-right: 0;
  }

  .list-inner {
    width: 100%;
  }
}

.list-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 18px 12px 12px 18px;
  flex: none;
}

.list-head h2 {
  margin: 0;
  font-family: var(--font-title);
  font-size: 16px;
  font-weight: var(--title-weight);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub {
  font-family: var(--font-meta);
  font-size: 12px;
  color: var(--text-3);
}

.list-head .icon-btn:first-of-type {
  margin-left: auto;
}

.batch-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  min-height: 48px;
  margin: 10px 10px 8px;
  padding: 6px 8px 6px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-pop);
}

.check-all {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  cursor: pointer;
}

.batch-title {
  flex: 1;
  min-width: 0;
  font-family: var(--font-title);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.batch-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.batch-btn {
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius);
  background: transparent;
  color: var(--text-2);
  font: inherit;
  font-size: 13px;
  line-height: 28px;
  white-space: nowrap;
  flex: none;
  cursor: pointer;
}

.batch-btn:hover:not(:disabled),
.batch-btn.is-on {
  background: var(--hover);
  color: var(--text);
}

.batch-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.batch-btn.danger {
  color: var(--accent);
}

.batch-btn.ghost {
  color: var(--text-3);
}

.note-pop {
  position: fixed;
  z-index: 40;
  width: 220px;
  max-height: min(320px, 55vh);
  overflow: auto;
}

.pop-item.danger {
  color: var(--accent);
}

.list-hint {
  padding: 0 18px 12px;
  font-size: 12px;
  color: var(--text-3);
  margin: 0;
}

.notes {
  flex: 1;
  overflow: auto;
  min-height: 0;
}

.note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 12px 14px 18px;
  border-bottom: 1px solid var(--line-soft);
  cursor: pointer;
  transition: background 0.15s;
}

.note.is-batch {
  padding-left: 14px;
}

.note:hover,
.note.is-menu {
  background: var(--hover);
}

.note.is-active,
.note.is-checked {
  background: var(--sel);
}

.note-check {
  margin-top: 4px;
  flex: none;
}

.note-body {
  min-width: 0;
  flex: 1;
}

.note-top {
  display: flex;
  align-items: flex-start;
  gap: 4px;
}

.note h3 {
  margin: 0 0 4px;
  flex: 1;
  min-width: 0;
  font-family: var(--font-title);
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.45;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-more {
  display: none;
  flex: none;
  margin-top: -2px;
}

.note:hover .row-more,
.note.is-menu .row-more {
  display: inline-grid;
}

.note p {
  margin: 0 0 6px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.note time {
  font-family: var(--font-meta);
  font-size: 12px;
  color: var(--text-3);
}

.left {
  color: var(--text-3);
}

.left.soon {
  color: var(--accent);
}

.list-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 0 24px 12vh;
  text-align: center;
  color: var(--text-3);
}

.list-empty p {
  margin: 0;
}

.list-empty.muted {
  display: block;
  padding: 24px 18px;
  text-align: left;
}
</style>

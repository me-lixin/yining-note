<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, type Ref, watch } from 'vue'
import { ImageTooLargeError, uploadImage } from '@/api/files'
import NoteEditor from '@/components/NoteEditor.vue'
import HistoryPanel from '@/components/HistoryPanel.vue'
import MobileEditorToolbar from '@/components/MobileEditorToolbar.vue'
import ShortcutHelp from '@/components/ShortcutHelp.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useWorkspaceStore } from '@/stores/workspace'
import { showToast } from '@/lib/toast'
import { useNarrowScreen } from '@/lib/narrow'
import { parseApiDate } from '@/lib/datetime'
import type { EditorActionId } from '@/editor/editorActions'
import FolderMovePicker from './FolderMovePicker.vue'
import SharePanel from './SharePanel.vue'

type ShellFocus = {
  sideCollapsed: Ref<boolean>
  listCollapsed: Ref<boolean>
  focusMode: Ref<boolean> | { value: boolean }
  toggleSide: () => void
  toggleList: () => void
}

const workspace = useWorkspaceStore()
const editorRef = ref<InstanceType<typeof NoteEditor> | null>(null)
const moreOpen = ref(false)
const moveOpen = ref(false)
const shareOpen = ref(false)
const shell = inject<ShellFocus>('shellFocus')
const narrow = useNarrowScreen()

const viewing = computed(() => workspace.viewingVersion)
const editorReadonly = computed(
  () => workspace.inTrash || !!workspace.viewingVersion,
)
const showMobileToolbar = computed(
  () =>
    narrow.value &&
    !!workspace.currentNote &&
    !workspace.inTrash &&
    !viewing.value &&
    !workspace.loadingNote,
)
const showDesktopEditActions = computed(
  () => !!workspace.currentNote && !workspace.inTrash && !viewing.value,
)

async function onEditorAction(id: EditorActionId) {
  if (editorReadonly.value) return
  await editorRef.value?.runAction(id)
}

const statusText = computed(() => {
  switch (workspace.saveStatus) {
    case 'saving':
      return '保存中'
    case 'unsaved':
      return '未保存'
    case 'saved':
      return '已保存'
    default:
      return '—'
  }
})

const crumbParts = computed(() => {
  if (workspace.scope === 'all' || workspace.scope === 'unfiled' || workspace.scope === 'trash') {
    return [workspace.scopeLabel]
  }
  const folder = workspace.folders.find((f) => f.id === workspace.scope)
  if (!folder) return [workspace.scopeLabel]
  const parts: string[] = [folder.name]
  let parentId = folder.parent_id
  while (parentId) {
    const parent = workspace.folders.find((f) => f.id === parentId)
    if (!parent) break
    parts.unshift(parent.name)
    parentId = parent.parent_id
  }
  return parts
})

const trashDaysLeft = computed(() => {
  const deletedAt = workspace.currentNote?.deleted_at
  if (!deletedAt) return null
  const expire = parseApiDate(deletedAt).getTime() + 30 * 24 * 60 * 60 * 1000
  return Math.max(0, Math.ceil((expire - Date.now()) / (24 * 60 * 60 * 1000)))
})

const docMeta = computed(() => {
  const note = workspace.currentNote
  if (!note) return ''
  if (viewing.value) {
    return `${formatMetaTime(viewing.value.created_at)} 的版本 · ${wordCount(viewing.value.content)} 字`
  }
  return `${formatMetaTime(note.updated_at)} 更新 · ${wordCount(note.content)} 字`
})

const createdFoot = computed(() => {
  const note = workspace.currentNote
  if (!note) return ''
  return `创建于 ${formatCreated(note.created_at)}`
})

function wordCount(text: string): number {
  return Array.from(text.replace(/\s+/g, '')).length
}

function formatMetaTime(iso: string): string {
  const d = parseApiDate(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startThat = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = Math.round((startToday - startThat) / 86400000)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (diff === 0) return `今天 ${hm}`
  if (diff === 1) return `昨天 ${hm}`
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
}

function formatCreated(iso: string): string {
  const d = parseApiDate(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

watch(
  () => workspace.reloadMarkdown,
  (md) => {
    if (md === null) return
    editorRef.value?.setMarkdown(md)
    workspace.clearReloadMarkdown()
  },
)

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    void workspace.flushSave()
  }
}

function onBeforeUnload() {
  void workspace.flushSave()
}

function onDocPointer(e: PointerEvent) {
  const t = e.target as HTMLElement | null
  if (!t?.closest('.more-wrap')) {
    moreOpen.value = false
    moveOpen.value = false
    shareOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('beforeunload', onBeforeUnload)
  document.addEventListener('pointerdown', onDocPointer)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('beforeunload', onBeforeUnload)
  document.removeEventListener('pointerdown', onDocPointer)
})

async function uploadFile(file: File): Promise<string> {
  try {
    return await uploadImage(file)
  } catch (e) {
    if (e instanceof ImageTooLargeError) {
      showToast({ title: '上传失败', message: e.message })
    }
    throw e
  }
}

function onUserEdit() {
  if (viewing.value) return
  const md = editorRef.value?.getMarkdown() ?? ''
  workspace.setContent(md)
}

async function onTrash() {
  moreOpen.value = false
  try {
    await workspace.moveCurrentToTrash()
    showToast({ message: '该笔记已移到回收站' })
  } catch (e) {
    showToast({ title: '删除失败', message: e instanceof Error ? e.message : '删除失败' })
  }
}

async function onRestore() {
  try {
    await workspace.restoreCurrent()
  } catch (e) {
    showToast({ title: '恢复失败', message: e instanceof Error ? e.message : '恢复失败' })
  }
}

async function onPurge() {
  const { confirmDialog } = await import('@/lib/confirm')
  const ok = await confirmDialog({
    title: '彻底删除',
    message: '将永久删除这篇笔记，此操作不可恢复。',
    confirmLabel: '彻底删除',
    cancelLabel: '取消',
    danger: true,
  })
  if (!ok) return
  try {
    await workspace.purgeCurrent()
    showToast({ message: '已彻底删除' })
  } catch (e) {
    showToast({ title: '删除失败', message: e instanceof Error ? e.message : '删除失败' })
  }
}

function onHistory() {
  moreOpen.value = false
  workspace.setHistoryOpen(!workspace.historyOpen)
}

function onExportMd() {
  moreOpen.value = false
  const note = workspace.currentNote
  if (!note) return
  const title = note.title.trim() || '无标题'
  const blob = new Blob([`# ${title}\n\n${note.content}`], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${title}.md`
  a.click()
  URL.revokeObjectURL(url)
}

async function onMove(folderId: string | null) {
  moreOpen.value = false
  moveOpen.value = false
  try {
    await workspace.moveCurrentToFolder(folderId)
    showToast({ message: '已移动' })
  } catch (e) {
    showToast({ title: '移动失败', message: e instanceof Error ? e.message : '移动失败' })
  }
}

function onBackFromVersion() {
  workspace.setViewingVersion(null)
}

async function onRestoreViewing() {
  const ver = workspace.viewingVersion
  if (!ver) return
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
    const { restoreVersion } = await import('@/api/versions')
    const note = workspace.currentNote
    if (!note) return
    const restored = await restoreVersion(note.id, ver.id)
    workspace.applyServerNote({
      id: restored.id,
      title: restored.title,
      content: restored.content,
      version: restored.version,
    })
    workspace.currentNote = {
      ...note,
      title: restored.title,
      content: restored.content,
      version: restored.version,
    }
    workspace.setViewingVersion(null)
    workspace.setHistoryOpen(false)
    showToast({ title: '已恢复', message: '已恢复到所选历史版本' })
  } catch (e) {
    showToast({ title: '恢复失败', message: e instanceof Error ? e.message : '恢复失败' })
  }
}

async function onCreateNote() {
  try {
    await workspace.createNote()
  } catch (e) {
    showToast({ title: '创建失败', message: e instanceof Error ? e.message : '创建失败' })
  }
}

function onMobileBack() {
  workspace.clearCurrentNote()
}
</script>

<template>
  <main class="editor">
    <header class="ed-bar">
      <button
        type="button"
        class="icon-btn mobile-back"
        title="返回"
        @click="onMobileBack"
      >
        <UiIcon name="left" />
      </button>
      <button
        type="button"
        class="icon-btn desktop-panel"
        title="收起或展开文件夹"
        :class="{ 'is-on': shell?.sideCollapsed.value }"
        @click="shell?.toggleSide()"
      >
        <UiIcon name="panel" />
      </button>
      <button
        type="button"
        class="icon-btn desktop-panel"
        title="收起或展开笔记列表"
        :class="{ 'is-on': shell?.listCollapsed.value }"
        @click="shell?.toggleList()"
      >
        <UiIcon name="list" />
      </button>
      <div class="crumb">
        <template v-for="(part, i) in crumbParts" :key="`${part}-${i}`">
          <span v-if="i > 0">/</span>
          <b>{{ part }}</b>
        </template>
      </div>
      <span class="sp" />
      <div v-if="workspace.currentNote && !workspace.inTrash && !viewing" class="ed-status">
        <span class="dot" :class="{ off: workspace.saveStatus !== 'saved' }" />
        {{ statusText }}
      </div>
      <template v-if="showDesktopEditActions">
        <button
          type="button"
          class="icon-btn desktop-edit"
          title="撤销"
          @click="onEditorAction('undo')"
        >
          <UiIcon name="undo" />
        </button>
        <button
          type="button"
          class="icon-btn desktop-edit"
          title="重做"
          @click="onEditorAction('redo')"
        >
          <UiIcon name="redo" />
        </button>
        <ShortcutHelp class="desktop-edit" />
      </template>
      <button
        v-if="workspace.currentNote && !workspace.inTrash"
        type="button"
        class="icon-btn"
        title="历史版本"
        :class="{ 'is-on': workspace.historyOpen }"
        @click="onHistory"
      >
        <UiIcon name="clock" />
      </button>
      <div v-if="workspace.currentNote && !workspace.inTrash" class="more-wrap">
        <button
          type="button"
          class="icon-btn"
          title="更多"
          :class="{ 'is-on': moreOpen }"
          @click="moreOpen = !moreOpen; moveOpen = false; shareOpen = false"
        >
          <UiIcon name="more" />
        </button>
        <div v-show="moreOpen" class="pop more-menu" role="menu">
          <button
            type="button"
            class="pop-item"
            @click="shareOpen = !shareOpen; moveOpen = false"
          >
            <UiIcon name="share" />
            分享…
          </button>
          <div v-if="shareOpen && workspace.currentNote" class="share-embed">
            <SharePanel
              :note-id="workspace.currentNote.id"
              @done="moreOpen = false; shareOpen = false"
            />
          </div>
          <button type="button" class="pop-item" @click="moveOpen = !moveOpen; shareOpen = false">
            <UiIcon name="folder" />
            移动到…
          </button>
          <div v-if="moveOpen" class="move-list">
            <FolderMovePicker :folders="workspace.folders" @select="onMove" />
          </div>
          <button type="button" class="pop-item" @click="onExportMd">
            <UiIcon name="file" />
            导出为 Markdown
          </button>
          <button type="button" class="pop-item" @click="onHistory">
            <UiIcon name="clock" />
            历史版本
          </button>
          <div class="pop-sep" />
          <button type="button" class="pop-item" @click="onTrash">
            <UiIcon name="trash" />
            移到回收站
          </button>
          <div class="pop-sep" />
          <div class="pop-foot">{{ createdFoot }}</div>
        </div>
      </div>
    </header>

    <div v-if="workspace.inTrash && workspace.currentNote" class="banner">
      <span>这篇笔记在回收站中，<b>{{ trashDaysLeft }} 天后</b>自动彻底删除。</span>
      <span class="sp" />
      <button type="button" class="btn" @click="onPurge">彻底删除</button>
      <button type="button" class="btn primary" @click="onRestore">恢复</button>
    </div>

    <div v-if="viewing && workspace.currentNote" class="banner">
      <span>正在查看 <b>{{ formatMetaTime(viewing.created_at) }}</b> 的版本，内容不可编辑。</span>
      <span class="sp" />
      <button type="button" class="btn" @click="onBackFromVersion">返回当前版本</button>
      <button type="button" class="btn primary" @click="onRestoreViewing">恢复此版本</button>
    </div>

    <div class="ed-main">
      <div v-if="workspace.loadingNote" class="ed-empty">加载中…</div>
      <div v-else-if="!workspace.currentNote" class="ed-empty">
        <p class="big">选择一篇笔记，或新建一篇</p>
        <p v-if="!workspace.inTrash"><kbd>⌘K</kbd> 搜索全部笔记</p>
        <button
          v-if="!workspace.inTrash"
          type="button"
          class="btn primary"
          @click="onCreateNote"
        >
          新建笔记
        </button>
      </div>
      <div v-else class="ed-scroll">
        <article class="doc">
          <input
            class="doc-title"
            :value="viewing ? viewing.title : workspace.currentNote.title"
            placeholder="无标题"
            :readonly="editorReadonly"
            @input="workspace.setTitle(($event.target as HTMLInputElement).value)"
          />
          <div class="doc-meta">{{ docMeta }}</div>
          <NoteEditor
            :key="workspace.currentNote.id + (workspace.inTrash ? '-trash' : '') + (viewing?.id ?? '')"
            ref="editorRef"
            :markdown="viewing ? viewing.content : workspace.currentNote.content"
            :readonly="editorReadonly"
            :upload="uploadFile"
            @user-edit="onUserEdit"
          />
        </article>
      </div>
      <HistoryPanel />
    </div>

    <MobileEditorToolbar
      v-if="showMobileToolbar"
      :disabled="editorReadonly"
      @action="onEditorAction"
    />
  </main>
</template>

<style scoped>
.editor {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  background: color-mix(in srgb, var(--bg) 94%, transparent);
}

.ed-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 48px;
  padding: 0 12px;
  flex: none;
}

.mobile-back {
  display: none;
}

.crumb {
  margin-left: 6px;
  font-size: 13px;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.crumb b {
  font-weight: 400;
  color: var(--text-2);
}

.crumb span {
  margin: 0 6px;
}

.sp {
  flex: 1;
}

.ed-status {
  margin-right: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-3);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

.dot.off {
  background: transparent;
  border: 1.5px solid var(--text-3);
}

.more-wrap {
  position: relative;
}

.more-menu {
  position: absolute;
  top: 44px;
  right: 12px;
  z-index: 6;
  width: 280px;
}

.share-embed {
  padding: 0 4px 4px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 4px;
}

.move-list {
  max-height: 240px;
  overflow: auto;
  padding: 0 0 4px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 4px;
}

.pop-foot {
  padding: 6px 10px 4px;
  font-size: 12px;
  color: var(--text-3);
}

.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  margin: 0 12px 4px;
  padding: 8px 8px 8px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--bg-list);
  font-size: 13px;
  color: var(--text-2);
}

.banner b {
  color: var(--text);
  font-weight: 600;
}

.ed-main {
  flex: 1;
  display: flex;
  min-height: 0;
}

.ed-empty {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding-bottom: 12vh;
  color: var(--text-3);
}

.ed-empty p {
  margin: 0;
}

.ed-empty .big {
  font-family: var(--font-title);
  font-size: 18px;
  color: var(--text-2);
}

.ed-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: var(--bg);
}

.doc {
  max-width: var(--doc-width);
  margin: 0 auto;
  padding: 56px 48px 180px;
  box-sizing: border-box;
  background: transparent;
  font-family: var(--font-doc);
  font-size: var(--doc-size);
  line-height: 1.85;
  color: var(--text);
}

.doc-title {
  display: block;
  width: 100%;
  margin: 0 0 10px;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text);
  font-family: var(--font-title);
  font-size: 2.1em;
  line-height: 1.3;
  font-weight: var(--title-weight);
  letter-spacing: 0.01em;
  padding: 0;
}

.doc-title::placeholder {
  color: var(--text-3);
  opacity: 1;
}

.doc-meta {
  margin-bottom: 40px;
  font-family: var(--font-meta);
  font-size: 12.5px;
  color: var(--text-3);
}

@media (max-width: 767px) {
  .ed-bar {
    height: 54px;
    padding: 0 10px;
  }

  .mobile-back {
    display: inline-grid;
    width: 44px;
    height: 44px;
  }

  .desktop-panel {
    display: none;
  }

  .desktop-edit {
    display: none;
  }

  .doc {
    max-width: none;
    padding: 22px 20px calc(80px + var(--yn-mobile-toolbar-h, 48px));
    font-size: 16px;
  }

  .ed-scroll {
    padding-bottom: var(--yn-mobile-toolbar-h, 48px);
  }

  .doc-title {
    font-size: 1.5em;
  }

  .doc-meta {
    margin-bottom: 26px;
  }
}
</style>

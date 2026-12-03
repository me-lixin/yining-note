<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useWorkspaceStore } from '@/stores/workspace'
import type { Folder } from '@/api/folders'
import { FOLDER_NAME_MAX, clampFolderName, folderActionMessage } from '@/lib/folders'
import { placeFixedMenu, refineFixedMenu } from '@/lib/placePop'
import { showToast } from '@/lib/toast'
import UiIcon from './UiIcon.vue'

const workspace = useWorkspaceStore()
const collapsed = ref<Set<string>>(new Set())
const collapseSeeded = ref(false)
const menuFor = ref<string | null>(null)
const menuPos = ref({ top: 0, left: 0 })
const movePanel = ref(false)

/** Default: only the first root folder is expanded. */
watch(
  () => workspace.folders,
  (folders) => {
    if (collapseSeeded.value || folders.length === 0) return
    const roots = folders
      .filter((f) => f.parent_id === null)
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    const withChildren = new Set(
      folders.filter((f) => f.parent_id !== null).map((f) => f.parent_id as string),
    )
    const next = new Set<string>()
    for (const root of roots.slice(1)) {
      if (withChildren.has(root.id)) next.add(root.id)
    }
    collapsed.value = next
    collapseSeeded.value = true
  },
  { immediate: true },
)

type Draft =
  | { kind: 'create'; parentId: string | null; name: string }
  | { kind: 'rename'; id: string; name: string }

const draft = ref<Draft | null>(null)
const draftInput = ref<HTMLInputElement | null>(null)

function bindDraftInput(el: unknown) {
  draftInput.value = (el as HTMLInputElement | null) ?? null
}

interface FlatRow {
  folder: Folder
  depth: number
  hasChildren: boolean
}

const rows = computed(() => {
  const byParent = new Map<string | null, Folder[]>()
  for (const f of workspace.folders) {
    const list = byParent.get(f.parent_id) ?? []
    list.push(f)
    byParent.set(f.parent_id, list)
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  }

  const out: FlatRow[] = []
  function walk(parentId: string | null, depth: number) {
    for (const folder of byParent.get(parentId) ?? []) {
      const children = byParent.get(folder.id) ?? []
      out.push({ folder, depth, hasChildren: children.length > 0 })
      if (children.length > 0 && !collapsed.value.has(folder.id)) {
        walk(folder.id, depth + 1)
      }
    }
  }
  walk(null, 0)
  return out
})

const draftDepth = computed(() => {
  if (!draft.value || draft.value.kind !== 'create') return 0
  if (!draft.value.parentId) return 0
  return 1
})

function toggle(id: string) {
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}

function closeMenu() {
  menuFor.value = null
  movePanel.value = false
}

async function refineMenu(anchor: HTMLElement) {
  await nextTick()
  const menu = document.querySelector('.folder-menu') as HTMLElement | null
  if (!menu || !menuFor.value) return
  menuPos.value = refineFixedMenu(menuPos.value, menu, anchor)
}

function openMenu(folderId: string, e: MouseEvent) {
  e.stopPropagation()
  e.preventDefault()
  const btn = e.currentTarget as HTMLElement
  if (menuFor.value === folderId) {
    closeMenu()
    return
  }
  movePanel.value = false
  menuPos.value = placeFixedMenu(btn, { width: 180, estHeight: 180, align: 'left' })
  menuFor.value = folderId
  void refineMenu(btn)
}

/** Level-1 folders eligible as move targets (exclude self + descendants). */
const moveTargets = computed(() => {
  const id = menuFor.value
  if (!id) return [] as Folder[]
  const byParent = new Map<string | null, Folder[]>()
  for (const f of workspace.folders) {
    const list = byParent.get(f.parent_id) ?? []
    list.push(f)
    byParent.set(f.parent_id, list)
  }
  const blocked = new Set<string>([id])
  const stack = [...(byParent.get(id) ?? [])]
  while (stack.length) {
    const cur = stack.pop()!
    blocked.add(cur.id)
    stack.push(...(byParent.get(cur.id) ?? []))
  }
  return (byParent.get(null) ?? [])
    .filter((f) => !blocked.has(f.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
})

async function openMovePanel() {
  movePanel.value = true
  await nextTick()
  const menu = document.querySelector('.folder-menu') as HTMLElement | null
  const btn = document.querySelector(`.tree-row.is-menu .row-more`) as HTMLElement | null
  if (!menu || !btn) return
  menuPos.value = refineFixedMenu(menuPos.value, menu, btn)
}

async function onMove(parentId: string | null) {
  const id = menuFor.value
  closeMenu()
  if (!id) return
  try {
    await workspace.moveFolder(id, parentId)
  } catch (e) {
    showToast({ message: folderActionMessage(e, '移动失败') })
  }
}

function onDocPointer(e: PointerEvent) {
  const t = e.target as HTMLElement | null
  if (!t?.closest('.folder-menu') && !t?.closest('.row-more')) closeMenu()
}

onMounted(() => document.addEventListener('pointerdown', onDocPointer))
onUnmounted(() => document.removeEventListener('pointerdown', onDocPointer))

async function focusDraft() {
  await nextTick()
  const el = draftInput.value
  if (!el) return
  el.focus()
  el.select()
}

function startCreateRoot() {
  closeMenu()
  draft.value = { kind: 'create', parentId: null, name: '新建文件夹' }
  void focusDraft()
}

function startCreateChild(parentId: string) {
  closeMenu()
  // Expand parent so the draft row is visible under it.
  const next = new Set(collapsed.value)
  next.delete(parentId)
  collapsed.value = next
  draft.value = { kind: 'create', parentId, name: '新建分组' }
  void focusDraft()
}

function startRename(folder: Folder) {
  closeMenu()
  draft.value = { kind: 'rename', id: folder.id, name: folder.name }
  void focusDraft()
}

function cancelDraft() {
  draft.value = null
}

async function commitDraft() {
  const d = draft.value
  if (!d) return
  const name = clampFolderName(d.name)
  if (!name) {
    cancelDraft()
    return
  }
  try {
    if (d.kind === 'create') {
      await workspace.createFolder(name, d.parentId)
    } else {
      const current = workspace.folders.find((f) => f.id === d.id)
      if (current && current.name === name) {
        cancelDraft()
        return
      }
      await workspace.renameFolder(d.id, name)
    }
    draft.value = null
  } catch (e) {
    showToast({ message: folderActionMessage(e, '操作失败') })
    void focusDraft()
  }
}

function onDraftKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    void commitDraft()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancelDraft()
  }
}

async function onDelete(folder: Folder) {
  closeMenu()
  const { confirmDialog } = await import('@/lib/confirm')
  const ok = await confirmDialog({
    title: '删除文件夹',
    message: `确定删除「${folder.name}」？文件夹内不能有笔记或子分组。`,
    confirmLabel: '删除',
    cancelLabel: '取消',
    danger: true,
  })
  if (!ok) return
  try {
    await workspace.deleteFolder(folder.id)
    showToast({ message: `已删除「${folder.name}」` })
  } catch (e) {
    showToast({ message: folderActionMessage(e, '删除失败') })
  }
}

function menuFolder(): FlatRow | undefined {
  return rows.value.find((r) => r.folder.id === menuFor.value)
}

/** Draft create row should render after its parent (or at end for root). */
function showCreateDraftAfter(row: FlatRow): boolean {
  const d = draft.value
  if (!d || d.kind !== 'create' || !d.parentId) return false
  return row.folder.id === d.parentId
}

const showRootCreateDraft = computed(
  () => draft.value?.kind === 'create' && draft.value.parentId === null,
)
</script>

<template>
  <div class="folder-block">
    <div class="nav-label">
      <span>文件夹</span>
      <button type="button" class="icon-btn sm" title="新建文件夹" @click="startCreateRoot">
        <UiIcon name="plus" />
      </button>
    </div>
    <ul class="tree">
      <li v-if="showRootCreateDraft" class="draft-li">
        <div class="tree-row is-draft" :style="{ paddingLeft: '10px' }">
          <span class="gap" />
          <UiIcon name="folder" />
          <input
            :ref="bindDraftInput"
            v-model="draft!.name"
            class="draft-input"
            :maxlength="FOLDER_NAME_MAX"
            @keydown="onDraftKey"
            @blur="commitDraft"
          />
        </div>
      </li>
      <template v-for="row in rows" :key="row.folder.id">
        <li>
          <div
            class="tree-row"
            :class="{
              'is-active': workspace.scope === row.folder.id && draft?.kind !== 'rename',
              'is-menu': menuFor === row.folder.id,
            }"
            :style="{ paddingLeft: `${10 + row.depth * 16}px` }"
            @click="workspace.selectScope(row.folder.id)"
          >
            <span
              v-if="row.hasChildren"
              class="chev-hit"
              @click.stop="toggle(row.folder.id)"
            >
              <UiIcon :name="collapsed.has(row.folder.id) ? 'right' : 'down'" />
            </span>
            <span v-else class="gap" />
            <UiIcon name="folder" />
            <input
              v-if="draft?.kind === 'rename' && draft.id === row.folder.id"
              :ref="bindDraftInput"
              v-model="draft.name"
              class="draft-input"
              :maxlength="FOLDER_NAME_MAX"
              @click.stop
              @keydown="onDraftKey"
              @blur="commitDraft"
            />
            <span v-else class="name" :title="row.folder.name">{{ row.folder.name }}</span>
            <span
              v-if="row.folder.note_count > 0 && !(draft?.kind === 'rename' && draft.id === row.folder.id)"
              class="count"
            >
              {{ row.folder.note_count }}
            </span>
            <button
              v-if="!(draft?.kind === 'rename' && draft.id === row.folder.id)"
              type="button"
              class="icon-btn sm row-more"
              title="更多"
              @click="openMenu(row.folder.id, $event)"
            >
              <UiIcon name="more" />
            </button>
          </div>
        </li>
        <li v-if="showCreateDraftAfter(row)" class="draft-li">
          <div class="tree-row is-draft" :style="{ paddingLeft: `${10 + draftDepth * 16}px` }">
            <span class="gap" />
            <UiIcon name="folder" />
            <input
              :ref="bindDraftInput"
              v-model="draft!.name"
              class="draft-input"
              :maxlength="FOLDER_NAME_MAX"
              @keydown="onDraftKey"
              @blur="commitDraft"
            />
          </div>
        </li>
      </template>
    </ul>

    <div
      v-if="menuFor && menuFolder()"
      class="pop folder-menu"
      role="menu"
      :style="{ top: `${menuPos.top}px`, left: `${menuPos.left}px` }"
    >
      <template v-if="!movePanel">
        <button
          v-if="menuFolder()!.depth === 0"
          type="button"
          class="pop-item"
          @click="startCreateChild(menuFor)"
        >
          <UiIcon name="plus" />
          新增分组
        </button>
        <button
          type="button"
          class="pop-item"
          @click="startRename(menuFolder()!.folder)"
        >
          <UiIcon name="pencil" />
          重命名
        </button>
        <button type="button" class="pop-item" @click="openMovePanel">
          <UiIcon name="folder" />
          移动到…
        </button>
        <div class="pop-sep" />
        <button
          type="button"
          class="pop-item danger"
          @click="onDelete(menuFolder()!.folder)"
        >
          <UiIcon name="trash" />
          删除
        </button>
      </template>
      <template v-else>
        <button type="button" class="pop-item" @click="movePanel = false">
          <UiIcon name="left" />
          返回
        </button>
        <div class="pop-sep" />
        <button
          type="button"
          class="pop-item"
          :class="{ 'is-sel': menuFolder()!.folder.parent_id === null }"
          @click="onMove(null)"
        >
          <UiIcon name="list" />
          根目录
        </button>
        <button
          v-for="t in moveTargets"
          :key="t.id"
          type="button"
          class="pop-item"
          :class="{ 'is-sel': menuFolder()!.folder.parent_id === t.id }"
          :title="t.name"
          @click="onMove(t.id)"
        >
          <UiIcon name="folder" />
          {{ t.name }}
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.folder-block {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
}

.tree {
  flex: 1;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-gutter: stable;
  /* Keep counts clear of classic/overlay scrollbars */
  padding-right: 12px;
  scrollbar-width: thin;
}

.tree-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 32px;
  padding-right: 10px;
  border-radius: var(--radius);
  text-align: left;
  background: none;
  border: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  box-sizing: border-box;
}

.tree-row:hover,
.tree-row.is-menu {
  background: var(--hover);
}

.tree-row.is-active {
  background: var(--sel);
  font-weight: 500;
}

.tree-row.is-draft {
  background: var(--sel);
  cursor: default;
}

.chev-hit {
  display: inline-grid;
  place-items: center;
  width: 12px;
  flex: none;
  color: var(--text-3);
}

.chev-hit :deep(.i) {
  width: 12px;
  height: 12px;
}

.gap {
  width: 12px;
  flex: none;
}

.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.count {
  margin-left: auto;
  flex: none;
  min-width: 1.25em;
  padding-right: 2px;
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.row-more {
  display: none;
  flex: none;
  margin-left: auto;
}

.tree-row:hover .row-more,
.tree-row.is-menu .row-more {
  display: inline-grid;
}

.tree-row:hover .count,
.tree-row.is-menu .count {
  display: none;
}

.draft-input {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--accent);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  outline: none;
  box-shadow: 0 0 0 2px var(--accent-soft);
}

.folder-menu {
  position: fixed;
  z-index: 30;
  min-width: 168px;
  max-width: 240px;
  max-height: min(60vh, 360px);
  overflow: auto;
}

.pop-item.danger {
  color: var(--accent);
}
</style>

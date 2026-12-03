import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as foldersApi from '@/api/folders'
import type { Folder } from '@/api/folders'
import * as notesApi from '@/api/notes'
import type { Note, NoteListItem, NotesFolderScope } from '@/api/notes'
import * as trashApi from '@/api/trash'
import type { TrashListItem } from '@/api/trash'
import { createAutosave, type NoteSnapshot } from '@/sync/autosave'
import { clearDraft, getDraft, putDraft } from '@/sync/drafts'
import { connectEvents, type EventsController } from '@/sync/events'
import { showToast } from '@/lib/toast'
import type { NoteVersion } from '@/api/versions'

export type Scope = NotesFolderScope | 'trash'

const IMPORT_EXT = new Set([
  'md',
  'markdown',
  'mdx',
  'txt',
  'text',
  'csv',
  'json',
  'log',
  'html',
  'htm',
  'xml',
  'yaml',
  'yml',
  'toml',
  'ini',
  'conf',
  'css',
  'js',
  'ts',
  'py',
  'rs',
  'go',
  'java',
  'c',
  'cpp',
  'h',
  'sh',
])

function titleFromImportName(name: string): string {
  const base = name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').trim()
  return base || '无标题'
}

function isImportableTextFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return IMPORT_EXT.has(ext)
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const folders = ref<Folder[]>([])
  const notes = ref<NoteListItem[]>([])
  const trashNotes = ref<TrashListItem[]>([])
  const currentNote = ref<(Note & { deleted_at?: string | null }) | null>(null)
  const scope = ref<Scope>('unfiled')
  const loadingFolders = ref(false)
  const loadingNotes = ref(false)
  const loadingNote = ref(false)
  const error = ref('')
  const saveStatus = ref<'idle' | 'saved' | 'saving' | 'unsaved'>('idle')
  /** When set, EditorPane should call setMarkdown then clear. */
  const reloadMarkdown = ref<string | null>(null)
  const historyOpen = ref(false)
  const viewingVersion = ref<NoteVersion | null>(null)
  const allCount = ref(0)
  const unfiledCount = ref(0)
  let eventsCtrl: EventsController | null = null

  const inTrash = computed(() => scope.value === 'trash')

  const autosave = createAutosave({
    getPayload: () => {
      const n = currentNote.value
      if (!n || inTrash.value) return null
      return {
        id: n.id,
        title: n.title,
        content: n.content,
        base_version: n.version,
      }
    },
    saveFn: async (payload) => {
      const saved = await notesApi.updateNote(payload.id, {
        title: payload.title,
        content: payload.content,
        base_version: payload.base_version,
      })
      return {
        id: saved.id,
        title: saved.title,
        content: saved.content,
        version: saved.version,
      }
    },
    onStatus: (status) => {
      saveStatus.value = status
    },
    onSaved: (snap) => {
      applySaved(snap)
      void clearDraft(snap.id)
    },
    onConflict: (serverNote) => {
      if (currentNote.value?.id !== serverNote.id) return
      void handleConflict(serverNote)
    },
  })

  async function persistDraft() {
    const n = currentNote.value
    if (!n || inTrash.value) return
    await putDraft({
      id: n.id,
      title: n.title,
      content: n.content,
      base_version: n.version,
      updated_at: Date.now(),
    })
  }

  async function handleConflict(serverNote: NoteSnapshot) {
    const local = currentNote.value
    if (!local || local.id !== serverNote.id) return

    const same =
      local.title === serverNote.title && local.content === serverNote.content
    if (same) {
      currentNote.value = { ...local, version: serverNote.version }
      return
    }

    const stamp = new Date()
    const label = `${stamp.getMonth() + 1}月${stamp.getDate()}日 ${String(stamp.getHours()).padStart(2, '0')}:${String(stamp.getMinutes()).padStart(2, '0')}`
    const copyTitle = `${local.title.trim() || '无标题'}（冲突副本 ${label}）`
    try {
      const copy = await notesApi.createNote(local.folder_id)
      await notesApi.updateNote(copy.id, {
        title: copyTitle,
        content: local.content,
        base_version: copy.version,
      })
      await loadNotes()
      await loadFolders()
      void refreshCounts()
    } catch (e) {
      showToast({ title: '冲突处理失败', message: e instanceof Error ? e.message : '创建冲突副本失败' })
    }

    showToast({
      title: '检测到冲突',
      message: '内容在其他设备已更新，已保存冲突副本，并加载服务器版本',
    })
    applyServerNote(serverNote)
  }

  function applySaved(snap: NoteSnapshot) {
    const cur = currentNote.value
    if (!cur || cur.id !== snap.id) return
    currentNote.value = {
      ...cur,
      title: snap.title,
      content: snap.content,
      version: snap.version,
    }
    const idx = notes.value.findIndex((n) => n.id === snap.id)
    if (idx >= 0) {
      const prev = notes.value[idx]!
      notes.value[idx] = {
        ...prev,
        title: snap.title,
        version: snap.version,
        excerpt: snap.content.slice(0, 120),
      }
    }
  }

  function applyServerNote(snap: NoteSnapshot) {
    const cur = currentNote.value
    if (!cur || cur.id !== snap.id) return
    currentNote.value = {
      ...cur,
      title: snap.title,
      content: snap.content,
      version: snap.version,
    }
    reloadMarkdown.value = snap.content
    applySaved(snap)
  }

  async function flushOrAlert() {
    try {
      await autosave.flush()
    } catch (e) {
      showToast({ title: '保存失败', message: e instanceof Error ? e.message : '保存失败' })
    }
  }

  async function refreshCounts() {
    try {
      const [all, unfiled] = await Promise.all([
        notesApi.listAllNotes('all'),
        notesApi.listAllNotes('unfiled'),
      ])
      allCount.value = all.length
      unfiledCount.value = unfiled.length
    } catch {
      // keep previous counts
    }
  }

  function clearReloadMarkdown() {
    reloadMarkdown.value = null
  }

  const scopeLabel = computed(() => {
    if (scope.value === 'all') return '全部笔记'
    if (scope.value === 'unfiled') return '未归类'
    if (scope.value === 'trash') return '回收站'
    return folders.value.find((f) => f.id === scope.value)?.name ?? '文件夹'
  })

  const createFolderId = computed(() => {
    if (scope.value === 'all' || scope.value === 'unfiled' || scope.value === 'trash') {
      return null
    }
    return scope.value
  })

  const listItems = computed(() => (inTrash.value ? trashNotes.value : notes.value))

  async function loadFolders() {
    loadingFolders.value = true
    try {
      folders.value = await foldersApi.listFolders()
    } finally {
      loadingFolders.value = false
    }
  }

  async function loadNotes() {
    loadingNotes.value = true
    error.value = ''
    try {
      if (scope.value === 'trash') {
        trashNotes.value = await trashApi.listTrash()
        notes.value = []
      } else {
        notes.value = await notesApi.listAllNotes(scope.value)
        trashNotes.value = []
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : '加载笔记失败'
      notes.value = []
      trashNotes.value = []
    } finally {
      loadingNotes.value = false
    }
  }

  async function bootstrap() {
    await Promise.all([loadFolders(), loadNotes(), refreshCounts()])
    eventsCtrl?.stop()
    eventsCtrl = connectEvents({
      onNote: (ev) => {
        void loadNotes()
        void refreshCounts()
        void (async () => {
          const cur = currentNote.value
          if (!cur || cur.id !== ev.note_id || inTrash.value) return
          if (autosave.isDirty()) return
          if (cur.version >= ev.version) return
          try {
            const note = await notesApi.getNote(ev.note_id)
            applyServerNote({
              id: note.id,
              title: note.title,
              content: note.content,
              version: note.version,
            })
          } catch {
            // ignore
          }
        })()
      },
      onTree: () => {
        void loadFolders()
        void loadNotes()
        void refreshCounts()
      },
    })
  }

  async function selectScope(next: Scope) {
    // 「全部笔记」已禁用；任何进入 all 的路径回退到未归类
    if (next === 'all') next = 'unfiled'
    await flushOrAlert()
    scope.value = next
    currentNote.value = null
    saveStatus.value = 'idle'
    historyOpen.value = false
    viewingVersion.value = null
    await loadNotes()
    if (next === 'unfiled') unfiledCount.value = notes.value.length
  }

  async function selectNote(id: string) {
    await flushOrAlert()
    loadingNote.value = true
    error.value = ''
    historyOpen.value = false
    viewingVersion.value = null
    try {
      if (inTrash.value) {
        const item = trashNotes.value.find((n) => n.id === id)
        if (!item) throw new Error('笔记不在回收站')
        currentNote.value = { ...item }
        saveStatus.value = 'idle'
      } else {
        const note = await notesApi.getNote(id)
        const draft = await getDraft(id)
        if (draft && draft.base_version === note.version) {
          if (draft.title !== note.title || draft.content !== note.content) {
            currentNote.value = {
              ...note,
              title: draft.title,
              content: draft.content,
            }
            saveStatus.value = 'unsaved'
            autosave.markDirty()
          } else {
            currentNote.value = note
            saveStatus.value = 'saved'
            await clearDraft(id)
          }
        } else if (draft && draft.base_version !== note.version) {
          if (draft.title !== note.title || draft.content !== note.content) {
            currentNote.value = {
              ...note,
              title: draft.title,
              content: draft.content,
            }
            await handleConflict({
              id: note.id,
              title: note.title,
              content: note.content,
              version: note.version,
            })
            await clearDraft(id)
          } else {
            currentNote.value = note
            saveStatus.value = 'saved'
            await clearDraft(id)
          }
        } else {
          currentNote.value = note
          saveStatus.value = 'saved'
        }
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : '加载笔记失败'
      currentNote.value = null
    } finally {
      loadingNote.value = false
    }
  }

  async function createFolder(name: string, parentId: string | null = null) {
    // Depth limit: only root folders may have children (max 2 levels).
    if (parentId) {
      const parent = folders.value.find((f) => f.id === parentId)
      if (!parent) throw new Error('父文件夹不存在')
      if (parent.parent_id !== null) throw new Error('最多两层分组，无法再向下新建')
    }
    const folder = await foldersApi.createFolder(name.trim(), parentId)
    await loadFolders()
    await selectScope(folder.id)
    return folder
  }

  async function renameFolder(id: string, name: string) {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('名称不能为空')
    await foldersApi.updateFolder(id, { name: trimmed })
    await loadFolders()
  }

  async function deleteFolder(id: string) {
    await foldersApi.deleteFolder(id)
    // Always refresh tree — selectScope alone does not reload folders.
    if (scope.value === id) {
      await selectScope('unfiled')
    }
    await loadFolders()
    await refreshCounts()
  }

  async function moveFolder(id: string, parentId: string | null) {
    const folder = folders.value.find((f) => f.id === id)
    if (!folder) throw new Error('文件夹不存在')
    if (folder.parent_id === parentId) return folder
    if (parentId !== null) {
      const parent = folders.value.find((f) => f.id === parentId)
      if (!parent) throw new Error('目标文件夹不存在')
      if (parent.parent_id !== null) throw new Error('只能移到根目录或一级文件夹下')
      if (parentId === id) throw new Error('不能移到自身')
    }
    const updated = await foldersApi.updateFolder(id, { parent_id: parentId })
    await loadFolders()
    await refreshCounts()
    return updated
  }

  /** Scope for opening a note without using「全部笔记」. */
  function scopeForNoteFolder(folderId: string | null): Scope {
    if (!folderId) return 'unfiled'
    if (folders.value.some((f) => f.id === folderId)) return folderId
    return 'unfiled'
  }

  async function createNote() {
    if (inTrash.value) return null
    await flushOrAlert()
    const note = await notesApi.createNote(createFolderId.value)
    await loadNotes()
    await loadFolders()
    await refreshCounts()
    currentNote.value = note
    saveStatus.value = 'saved'
    return note
  }

  /** Create one note per text file in the current folder; does not open them. */
  async function importTextFiles(files: File[]): Promise<{ ok: number; fail: number }> {
    if (inTrash.value) return { ok: 0, fail: files.length }
    const candidates = files.filter(isImportableTextFile)
    const skipped = files.length - candidates.length
    if (!candidates.length) return { ok: 0, fail: files.length || 1 }
    await flushOrAlert()
    const folderId = createFolderId.value
    let ok = 0
    let fail = skipped
    for (const file of candidates) {
      try {
        const raw = await file.text()
        const content = raw.replace(/^\uFEFF/, '')
        const title = titleFromImportName(file.name)
        const note = await notesApi.createNote(folderId)
        await notesApi.updateNote(note.id, {
          title,
          content,
          base_version: note.version,
        })
        ok += 1
      } catch {
        fail += 1
      }
    }
    await loadNotes()
    await loadFolders()
    await refreshCounts()
    return { ok, fail }
  }

  function clearCurrentNote() {
    currentNote.value = null
    historyOpen.value = false
    viewingVersion.value = null
    saveStatus.value = 'idle'
  }

  async function moveCurrentToTrash() {
    const n = currentNote.value
    if (!n || inTrash.value) return
    await flushOrAlert()
    await notesApi.deleteNote(n.id)
    currentNote.value = null
    await loadNotes()
    await loadFolders()
    await refreshCounts()
  }

  async function moveCurrentToFolder(folderId: string | null) {
    const n = currentNote.value
    if (!n || inTrash.value) return
    await flushOrAlert()
    const moved = await notesApi.moveNote(n.id, folderId)
    currentNote.value = { ...n, ...moved, content: n.content }
    await loadNotes()
    await loadFolders()
    await refreshCounts()
  }

  async function batchMoveToFolder(ids: string[], folderId: string | null) {
    if (inTrash.value || !ids.length) return
    await flushOrAlert()
    for (const id of ids) {
      await notesApi.moveNote(id, folderId)
    }
    if (currentNote.value && ids.includes(currentNote.value.id)) {
      currentNote.value = { ...currentNote.value, folder_id: folderId }
    }
    await loadNotes()
    await loadFolders()
    await refreshCounts()
  }

  async function batchMoveToTrash(ids: string[]) {
    if (inTrash.value || !ids.length) return
    await flushOrAlert()
    for (const id of ids) {
      await notesApi.deleteNote(id)
    }
    if (currentNote.value && ids.includes(currentNote.value.id)) {
      currentNote.value = null
      saveStatus.value = 'idle'
    }
    await loadNotes()
    await loadFolders()
    await refreshCounts()
  }

  async function restoreCurrent() {
    const n = currentNote.value
    if (!n || !inTrash.value) return
    const restored = await trashApi.restoreNote(n.id)
    await loadFolders()
    await selectScope(scopeForNoteFolder(restored.folder_id))
    await selectNote(n.id)
  }

  async function purgeCurrent() {
    const n = currentNote.value
    if (!n || !inTrash.value) return
    await trashApi.purgeNote(n.id)
    currentNote.value = null
    await loadNotes()
  }

  async function emptyTrash() {
    await trashApi.emptyTrash()
    currentNote.value = null
    await loadNotes()
  }

  function setTitle(title: string) {
    if (!currentNote.value || inTrash.value) return
    currentNote.value = { ...currentNote.value, title }
    autosave.markDirty()
    void persistDraft()
  }

  function setContent(content: string) {
    if (!currentNote.value || inTrash.value) return
    currentNote.value = { ...currentNote.value, content }
    autosave.markDirty()
    void persistDraft()
  }

  function flushSave() {
    return autosave.flush()
  }

  function isDirty() {
    return autosave.isDirty()
  }

  function setHistoryOpen(open: boolean) {
    historyOpen.value = open
    if (!open) viewingVersion.value = null
  }

  function setViewingVersion(ver: NoteVersion | null) {
    viewingVersion.value = ver
    if (ver) {
      reloadMarkdown.value = ver.content
    } else if (currentNote.value) {
      reloadMarkdown.value = currentNote.value.content
    }
  }

  return {
    folders,
    notes,
    trashNotes,
    listItems,
    currentNote,
    scope,
    scopeLabel,
    inTrash,
    loadingFolders,
    loadingNotes,
    loadingNote,
    error,
    saveStatus,
    reloadMarkdown,
    historyOpen,
    viewingVersion,
    allCount,
    unfiledCount,
    clearReloadMarkdown,
    bootstrap,
    loadFolders,
    loadNotes,
    refreshCounts,
    selectScope,
    selectNote,
    createFolder,
    renameFolder,
    deleteFolder,
    moveFolder,
    scopeForNoteFolder,
    createNote,
    importTextFiles,
    clearCurrentNote,
    moveCurrentToTrash,
    moveCurrentToFolder,
    batchMoveToFolder,
    batchMoveToTrash,
    restoreCurrent,
    purgeCurrent,
    emptyTrash,
    setTitle,
    setContent,
    flushSave,
    isDirty,
    setHistoryOpen,
    setViewingVersion,
    applyServerNote,
  }
})

import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as foldersApi from '@/api/folders'
import type { Folder } from '@/api/folders'
import * as notesApi from '@/api/notes'
import type { Note, NoteListItem, NotesFolderScope } from '@/api/notes'
import { createAutosave, type NoteSnapshot } from '@/sync/autosave'

export type Scope = NotesFolderScope

export const useWorkspaceStore = defineStore('workspace', () => {
  const folders = ref<Folder[]>([])
  const notes = ref<NoteListItem[]>([])
  const currentNote = ref<Note | null>(null)
  const scope = ref<Scope>('all')
  const loadingFolders = ref(false)
  const loadingNotes = ref(false)
  const loadingNote = ref(false)
  const error = ref('')
  const saveStatus = ref<'idle' | 'saved' | 'saving' | 'unsaved'>('idle')
  /** When set, EditorPane should call setMarkdown then clear. */
  const reloadMarkdown = ref<string | null>(null)

  const autosave = createAutosave({
    getPayload: () => {
      const n = currentNote.value
      if (!n) return null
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
    },
    onConflict: (serverNote) => {
      window.alert('内容在其他设备已更新，将加载服务器版本')
      applyServerNote(serverNote)
    },
  })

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
    if (!cur || cur.id !== snap.id) {
      currentNote.value = {
        id: snap.id,
        folder_id: null,
        title: snap.title,
        content: snap.content,
        excerpt: snap.content.slice(0, 120),
        version: snap.version,
        created_at: '',
        updated_at: '',
      }
    } else {
      currentNote.value = {
        ...cur,
        title: snap.title,
        content: snap.content,
        version: snap.version,
      }
    }
    reloadMarkdown.value = snap.content
    applySaved(snap)
  }

  function clearReloadMarkdown() {
    reloadMarkdown.value = null
  }

  const scopeLabel = computed(() => {
    if (scope.value === 'all') return '全部笔记'
    if (scope.value === 'unfiled') return '未归类'
    return folders.value.find((f) => f.id === scope.value)?.name ?? '文件夹'
  })

  const createFolderId = computed(() => {
    if (scope.value === 'all' || scope.value === 'unfiled') return null
    return scope.value
  })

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
      notes.value = await notesApi.listNotes(scope.value)
    } catch (e) {
      error.value = e instanceof Error ? e.message : '加载笔记失败'
      notes.value = []
    } finally {
      loadingNotes.value = false
    }
  }

  async function bootstrap() {
    await Promise.all([loadFolders(), loadNotes()])
  }

  async function selectScope(next: Scope) {
    await autosave.flush()
    scope.value = next
    currentNote.value = null
    saveStatus.value = 'idle'
    await loadNotes()
  }

  async function selectNote(id: string) {
    await autosave.flush()
    loadingNote.value = true
    error.value = ''
    try {
      currentNote.value = await notesApi.getNote(id)
      saveStatus.value = 'saved'
    } catch (e) {
      error.value = e instanceof Error ? e.message : '加载笔记失败'
      currentNote.value = null
    } finally {
      loadingNote.value = false
    }
  }

  async function createFolder(name: string, parentId: string | null = null) {
    const folder = await foldersApi.createFolder(name.trim(), parentId)
    await loadFolders()
    await selectScope(folder.id)
    return folder
  }

  async function createNote() {
    await autosave.flush()
    const note = await notesApi.createNote(createFolderId.value)
    await loadNotes()
    currentNote.value = note
    saveStatus.value = 'saved'
    return note
  }

  function setTitle(title: string) {
    if (!currentNote.value) return
    currentNote.value = { ...currentNote.value, title }
    autosave.markDirty()
  }

  function setContent(content: string) {
    if (!currentNote.value) return
    currentNote.value = { ...currentNote.value, content }
    autosave.markDirty()
  }

  function flushSave() {
    return autosave.flush()
  }

  function isDirty() {
    return autosave.isDirty()
  }

  return {
    folders,
    notes,
    currentNote,
    scope,
    scopeLabel,
    loadingFolders,
    loadingNotes,
    loadingNote,
    error,
    saveStatus,
    reloadMarkdown,
    clearReloadMarkdown,
    bootstrap,
    loadFolders,
    loadNotes,
    selectScope,
    selectNote,
    createFolder,
    createNote,
    setTitle,
    setContent,
    flushSave,
    isDirty,
  }
})

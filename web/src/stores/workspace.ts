import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as foldersApi from '@/api/folders'
import type { Folder } from '@/api/folders'
import * as notesApi from '@/api/notes'
import type { Note, NoteListItem, NotesFolderScope } from '@/api/notes'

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
  /** Placeholder until Task 9 autosave. */
  const saveStatus = ref<'idle' | 'saved' | 'saving' | 'unsaved'>('idle')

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
    scope.value = next
    currentNote.value = null
    saveStatus.value = 'idle'
    await loadNotes()
  }

  async function selectNote(id: string) {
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
    const note = await notesApi.createNote(createFolderId.value)
    await loadNotes()
    currentNote.value = note
    saveStatus.value = 'saved'
    return note
  }

  function setTitle(title: string) {
    if (!currentNote.value) return
    currentNote.value = { ...currentNote.value, title }
    saveStatus.value = 'unsaved'
  }

  function setContent(content: string) {
    if (!currentNote.value) return
    currentNote.value = { ...currentNote.value, content }
    saveStatus.value = 'unsaved'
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
    bootstrap,
    loadFolders,
    loadNotes,
    selectScope,
    selectNote,
    createFolder,
    createNote,
    setTitle,
    setContent,
  }
})

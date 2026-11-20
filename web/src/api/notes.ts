import { api } from './client'

export interface NoteListItem {
  id: string
  folder_id: string | null
  title: string
  excerpt: string
  version: number
  created_at: string
  updated_at: string
}

export interface Note extends NoteListItem {
  content: string
}

export type NotesFolderScope = 'all' | 'unfiled' | string

export function listNotes(folder: NotesFolderScope = 'all', offset = 0): Promise<NoteListItem[]> {
  const params = new URLSearchParams({
    folder,
    offset: String(offset),
  })
  return api<NoteListItem[]>(`/api/notes?${params}`)
}

export function getNote(id: string): Promise<Note> {
  return api<Note>(`/api/notes/${id}`)
}

export function createNote(folderId: string | null = null): Promise<Note> {
  return api<Note>('/api/notes', {
    method: 'POST',
    body: JSON.stringify({ folder_id: folderId }),
  })
}

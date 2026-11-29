import { api } from './client'
import type { Note, NoteListItem } from './notes'

export type TrashListItem = NoteListItem & { deleted_at: string; content: string }

export function listTrash(): Promise<TrashListItem[]> {
  return api<TrashListItem[]>('/api/trash')
}

export function restoreNote(id: string): Promise<Note> {
  return api<Note>(`/api/notes/${id}/restore`, { method: 'POST' })
}

export function purgeNote(id: string): Promise<void> {
  return api<void>(`/api/trash/${id}`, { method: 'DELETE' })
}

export function emptyTrash(): Promise<void> {
  return api<void>('/api/trash', { method: 'DELETE' })
}

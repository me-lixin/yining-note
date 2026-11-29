import { api } from './client'
import type { Note } from './notes'

export interface NoteVersionSummary {
  id: string
  title: string
  created_at: string
}

export interface NoteVersion extends NoteVersionSummary {
  note_id: string
  content: string
}

export function listVersions(noteId: string): Promise<NoteVersionSummary[]> {
  return api(`/api/notes/${noteId}/versions`)
}

export function getVersion(noteId: string, vid: string): Promise<NoteVersion> {
  return api(`/api/notes/${noteId}/versions/${vid}`)
}

export function restoreVersion(noteId: string, vid: string): Promise<Note> {
  return api(`/api/notes/${noteId}/versions/${vid}/restore`, { method: 'POST' })
}

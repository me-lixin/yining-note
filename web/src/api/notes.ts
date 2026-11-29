import { api, ApiError } from './client'
import { getClientId } from '@/sync/clientId'
import { VersionConflictError } from '@/sync/autosave'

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

/** Fetch all pages (server page size is 100). */
export async function listAllNotes(folder: NotesFolderScope = 'all'): Promise<NoteListItem[]> {
  const pageSize = 100
  const all: NoteListItem[] = []
  let offset = 0
  for (;;) {
    const page = await listNotes(folder, offset)
    all.push(...page)
    if (page.length < pageSize) break
    offset += pageSize
  }
  return all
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

export function deleteNote(id: string): Promise<void> {
  return api<void>(`/api/notes/${id}`, { method: 'DELETE' })
}

export function moveNote(id: string, folderId: string | null): Promise<Note> {
  return api<Note>(`/api/notes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ folder_id: folderId }),
  })
}

export async function updateNote(
  id: string,
  body: { title: string; content: string; base_version: number },
): Promise<Note> {
  const res = await fetch(`/api/notes/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Id': getClientId(),
    },
    credentials: 'include',
    body: JSON.stringify(body),
  })

  if (res.status === 409) {
    let note: Note | null = null
    try {
      const data = (await res.json()) as { note?: Note }
      if (data.note) note = data.note
    } catch {
      // ignore parse errors
    }
    if (note) throw new VersionConflictError(note)
    throw new ApiError(409, 'version_conflict', '版本不一致')
  }

  if (!res.ok) {
    let code = 'error'
    let message = res.statusText || 'Request failed'
    try {
      const data = (await res.json()) as { code?: string; message?: string }
      if (data.code) code = data.code
      if (data.message) message = data.message
    } catch {
      // non-JSON
    }
    throw new ApiError(res.status, code, message)
  }

  return (await res.json()) as Note
}

import { api } from './client'
import type { NoteListItem } from './notes'

export function searchNotes(q: string): Promise<NoteListItem[]> {
  const params = new URLSearchParams({ q })
  return api(`/api/search?${params}`)
}

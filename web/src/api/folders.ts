import { api } from './client'

export interface Folder {
  id: string
  parent_id: string | null
  name: string
  note_count: number
  created_at: string
  updated_at: string
}

export function listFolders(): Promise<Folder[]> {
  return api<Folder[]>('/api/folders')
}

export function createFolder(name: string, parentId: string | null = null): Promise<Folder> {
  return api<Folder>('/api/folders', {
    method: 'POST',
    body: JSON.stringify({ name, parent_id: parentId }),
  })
}

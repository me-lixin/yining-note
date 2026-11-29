import { api } from './client'

export interface ShareState {
  enabled: boolean
  url: string | null
}

export interface PublicShare {
  title: string
  content: string
  updated_at: string
}

export function getShare(noteId: string): Promise<ShareState> {
  return api<ShareState>(`/api/notes/${noteId}/share`)
}

export function enableShare(noteId: string): Promise<ShareState> {
  return api<ShareState>(`/api/notes/${noteId}/share`, { method: 'POST' })
}

export function disableShare(noteId: string): Promise<ShareState> {
  return api<ShareState>(`/api/notes/${noteId}/share`, { method: 'DELETE' })
}

export function getPublicShare(token: string): Promise<PublicShare> {
  return api<PublicShare>(`/api/public/shares/${token}`)
}

export function absoluteShareUrl(path: string): string {
  return `${window.location.origin}${path}`
}

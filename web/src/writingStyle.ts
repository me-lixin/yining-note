import { getWritingStyle, type WritingStyleId } from './writingStyles/registry'

const STORAGE_KEY = 'yn-writing-style'

export function getStoredWritingStyle(): WritingStyleId {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw && getWritingStyle(raw)) return raw
  return 'default'
}

export function applyWritingStyle(id: WritingStyleId): void {
  const next = getWritingStyle(id) ? id : 'default'
  document.documentElement.setAttribute('data-writing-style', next)
  localStorage.setItem(STORAGE_KEY, next)
}

export function initWritingStyle(): WritingStyleId {
  const id = getStoredWritingStyle()
  document.documentElement.setAttribute('data-writing-style', id)
  return id
}

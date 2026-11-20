export type ThemeId = 'paper' | 'graphite' | 'celadon'

const STORAGE_KEY = 'yn-theme'
const THEMES: ThemeId[] = ['paper', 'graphite', 'celadon']

function isTheme(value: string | null): value is ThemeId {
  return value !== null && (THEMES as string[]).includes(value)
}

export function getStoredTheme(): ThemeId {
  const raw = localStorage.getItem(STORAGE_KEY)
  return isTheme(raw) ? raw : 'paper'
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.setAttribute('data-theme', theme)
  localStorage.setItem(STORAGE_KEY, theme)
}

export function initTheme(): ThemeId {
  const theme = getStoredTheme()
  document.documentElement.setAttribute('data-theme', theme)
  return theme
}

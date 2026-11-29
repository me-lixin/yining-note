export type ImageViewerState = {
  src: string
  sources: string[]
  index: number
  caption: string
}

type Listener = (state: ImageViewerState | null) => void

const listeners = new Set<Listener>()

export function onImageViewer(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function openImageViewer(src: string, caption = '', sources?: string[]): void {
  const list = (sources?.length ? sources : [src]).filter(Boolean)
  const index = Math.max(0, list.indexOf(src))
  const state: ImageViewerState = {
    src: list[index] ?? src,
    sources: list,
    index: list[index] ? index : 0,
    caption,
  }
  for (const listener of listeners) listener(state)
}

export function closeImageViewer(): void {
  for (const listener of listeners) listener(null)
}

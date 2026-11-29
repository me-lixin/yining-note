export type ToastPayload = {
  title?: string
  message: string
  durationMs?: number
}

type Listener = (payload: ToastPayload | null) => void

const listeners = new Set<Listener>()

export function onToast(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function showToast(payload: ToastPayload): void {
  for (const listener of listeners) listener(payload)
}

export function hideToast(): void {
  for (const listener of listeners) listener(null)
}

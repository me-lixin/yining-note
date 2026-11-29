import { getClientId } from './clientId'

export type SyncEvent =
  | { type: 'note'; note_id: string; version: number; client_id?: string | null }
  | { type: 'tree'; client_id?: string | null }

export interface EventsController {
  stop: () => void
}

export function connectEvents(handlers: {
  onNote: (ev: Extract<SyncEvent, { type: 'note' }>) => void
  onTree: () => void
}): EventsController {
  const clientId = getClientId()
  let es: EventSource | null = null
  let stopped = false
  let retryMs = 2000

  function start() {
    if (stopped) return
    es = new EventSource('/api/events', { withCredentials: true })
    es.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data) as SyncEvent
        if (data.client_id && data.client_id === clientId) return
        if (data.type === 'note') handlers.onNote(data)
        if (data.type === 'tree') handlers.onTree()
        retryMs = 2000
      } catch {
        // ignore
      }
    }
    es.onerror = () => {
      es?.close()
      es = null
      if (stopped) return
      window.setTimeout(start, retryMs)
      retryMs = Math.min(retryMs * 1.5, 30_000)
    }
  }

  start()

  return {
    stop() {
      stopped = true
      es?.close()
      es = null
    },
  }
}

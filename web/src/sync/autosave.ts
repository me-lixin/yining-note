export type SaveStatus = 'saved' | 'saving' | 'unsaved'

export interface NoteSnapshot {
  id: string
  title: string
  content: string
  version: number
}

export interface SavePayload {
  id: string
  title: string
  content: string
  base_version: number
}

export class VersionConflictError extends Error {
  readonly note: NoteSnapshot

  constructor(note: NoteSnapshot) {
    super('version_conflict')
    this.name = 'VersionConflictError'
    this.note = note
  }
}

export interface AutosaveOptions {
  saveFn: (payload: SavePayload) => Promise<NoteSnapshot>
  getPayload: () => SavePayload | null
  onStatus?: (status: SaveStatus) => void
  onConflict?: (serverNote: NoteSnapshot) => void
  onSaved?: (note: NoteSnapshot) => void
  idleMs?: number
  maxWaitMs?: number
}

export interface AutosaveController {
  markDirty: () => void
  flush: () => Promise<void>
  isDirty: () => boolean
  dispose: () => void
}

const DEFAULT_IDLE_MS = 1500
const DEFAULT_MAX_WAIT_MS = 10_000

export function createAutosave(options: AutosaveOptions): AutosaveController {
  const idleMs = options.idleMs ?? DEFAULT_IDLE_MS
  const maxWaitMs = options.maxWaitMs ?? DEFAULT_MAX_WAIT_MS

  let dirty = false
  let saving = false
  let pendingDuringSave = false
  let idleTimer: ReturnType<typeof setTimeout> | null = null
  let maxTimer: ReturnType<typeof setTimeout> | null = null
  let saveChain: Promise<void> = Promise.resolve()

  function setStatus(status: SaveStatus) {
    options.onStatus?.(status)
  }

  function clearTimers() {
    if (idleTimer !== null) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    if (maxTimer !== null) {
      clearTimeout(maxTimer)
      maxTimer = null
    }
  }

  function enqueueSave(): Promise<void> {
    const job = saveChain.catch(() => undefined).then(() => runSave())
    // Keep the chain settled so later enqueues can run after a rejection.
    saveChain = job.then(
      () => undefined,
      () => undefined,
    )
    return job
  }

  function schedule() {
    if (idleTimer !== null) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      idleTimer = null
      void enqueueSave()
    }, idleMs)

    if (maxTimer === null) {
      maxTimer = setTimeout(() => {
        maxTimer = null
        void enqueueSave()
      }, maxWaitMs)
    }
  }

  async function runSave(): Promise<void> {
    if (saving) {
      pendingDuringSave = true
      return
    }
    if (!dirty) return

    clearTimers()
    const payload = options.getPayload()
    if (!payload) {
      dirty = false
      setStatus('saved')
      return
    }

    saving = true
    setStatus('saving')
    try {
      const saved = await options.saveFn(payload)
      options.onSaved?.(saved)
      retryIndex = 0
      dirty = pendingDuringSave
      pendingDuringSave = false
      if (dirty) {
        setStatus('unsaved')
        schedule()
      } else {
        setStatus('saved')
      }
    } catch (e) {
      if (e instanceof VersionConflictError) {
        dirty = false
        pendingDuringSave = false
        options.onConflict?.(e.note)
        setStatus('saved')
        return
      }
      setStatus('unsaved')
      // Network / server errors: keep dirty and retry with backoff.
      scheduleRetry()
      throw e
    } finally {
      saving = false
    }
  }

  const retryDelays = [2000, 5000, 15000, 30000]
  let retryIndex = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  function scheduleRetry() {
    if (retryTimer !== null) return
    const delay = retryDelays[Math.min(retryIndex, retryDelays.length - 1)]!
    retryIndex += 1
    retryTimer = setTimeout(() => {
      retryTimer = null
      void enqueueSave()
    }, delay)
  }

  function onOnline() {
    retryIndex = 0
    if (dirty) void enqueueSave()
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline)
  }

  return {
    markDirty() {
      dirty = true
      setStatus('unsaved')
      if (saving) {
        pendingDuringSave = true
        return
      }
      schedule()
    },

    async flush() {
      clearTimers()
      await saveChain
      if (dirty) {
        await enqueueSave()
      }
    },

    isDirty() {
      return dirty
    },

    dispose() {
      clearTimers()
      if (retryTimer !== null) clearTimeout(retryTimer)
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline)
      }
      dirty = false
      pendingDuringSave = false
    },
  }
}

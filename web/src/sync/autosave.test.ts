import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutosave, VersionConflictError, type NoteSnapshot } from './autosave'

const note: NoteSnapshot = {
  id: 'n1',
  title: 'T',
  content: 'hello',
  version: 1,
}

describe('createAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('saves once after 1.5s idle following markDirty', async () => {
    const saveFn = vi.fn().mockResolvedValue({ ...note, version: 2 })
    const getPayload = vi.fn(() => ({
      id: note.id,
      title: note.title,
      content: 'edited',
      base_version: note.version,
    }))
    const as = createAutosave({ saveFn, getPayload })

    as.markDirty()
    expect(saveFn).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1499)
    expect(saveFn).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(saveFn).toHaveBeenCalledTimes(1)
    expect(saveFn).toHaveBeenCalledWith({
      id: 'n1',
      title: 'T',
      content: 'edited',
      base_version: 1,
    })

    as.dispose()
  })

  it('saves at least once within 10s of continuous editing', async () => {
    const saveFn = vi.fn().mockResolvedValue({ ...note, version: 2 })
    const as = createAutosave({
      saveFn,
      getPayload: () => ({
        id: note.id,
        title: note.title,
        content: 'x',
        base_version: note.version,
      }),
    })

    as.markDirty()
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(500)
      as.markDirty()
    }

    expect(saveFn.mock.calls.length).toBeGreaterThanOrEqual(1)
    as.dispose()
  })

  it('on 409 calls onConflict and clears dirty', async () => {
    const server: NoteSnapshot = {
      id: 'n1',
      title: 'Server',
      content: 'server body',
      version: 2,
    }
    const saveFn = vi.fn().mockRejectedValue(new VersionConflictError(server))
    const onConflict = vi.fn()
    const as = createAutosave({
      saveFn,
      onConflict,
      getPayload: () => ({
        id: note.id,
        title: 'Stale',
        content: 'stale',
        base_version: 1,
      }),
    })

    as.markDirty()
    expect(as.isDirty()).toBe(true)

    await vi.advanceTimersByTimeAsync(1500)
    await Promise.resolve()

    expect(onConflict).toHaveBeenCalledTimes(1)
    expect(onConflict).toHaveBeenCalledWith(server)
    expect(as.isDirty()).toBe(false)

    as.dispose()
  })

  it('flush waits for in-flight timer save to finish', async () => {
    let resolveSave!: (n: NoteSnapshot) => void
    const saveFn = vi.fn(
      () =>
        new Promise<NoteSnapshot>((resolve) => {
          resolveSave = resolve
        }),
    )
    const as = createAutosave({
      saveFn,
      getPayload: () => ({
        id: note.id,
        title: note.title,
        content: 'edited',
        base_version: note.version,
      }),
    })

    as.markDirty()
    await vi.advanceTimersByTimeAsync(1500)
    expect(saveFn).toHaveBeenCalledTimes(1)

    let flushed = false
    const flushPromise = as.flush().then(() => {
      flushed = true
    })
    await Promise.resolve()
    expect(flushed).toBe(false)

    resolveSave({ ...note, version: 2 })
    await flushPromise
    expect(flushed).toBe(true)

    as.dispose()
  })

  it('flush rejects on non-409 save failure and stays dirty', async () => {
    const saveFn = vi.fn().mockRejectedValue(new Error('network'))
    const as = createAutosave({
      saveFn,
      getPayload: () => ({
        id: note.id,
        title: note.title,
        content: 'edited',
        base_version: note.version,
      }),
    })

    as.markDirty()
    await expect(as.flush()).rejects.toThrow('network')
    expect(as.isDirty()).toBe(true)

    as.dispose()
  })
})

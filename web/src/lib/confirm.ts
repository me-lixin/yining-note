export type ConfirmOptions = {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

type Listener = (state: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null) => void

const listeners = new Set<Listener>()

export function onConfirm(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** App-styled confirm. Resolves true if confirmed. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      for (const listener of listeners) listener(null)
      resolve(ok)
    }
    for (const listener of listeners) {
      listener({ ...options, resolve: finish })
    }
    // No UI mounted — fall back so callers still work in tests.
    if (!listeners.size) resolve(window.confirm(`${options.title}\n${options.message}`))
  })
}

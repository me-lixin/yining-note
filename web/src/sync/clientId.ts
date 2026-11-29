const KEY = 'yn-client-id'

/** Works on http://ip (non-secure context) where crypto.randomUUID is missing. */
function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(16)
    crypto.getRandomValues(buf)
    buf[6] = (buf[6] & 0x0f) | 0x40
    buf[8] = (buf[8] & 0x3f) | 0x80
    const hex = [...buf].map((b) => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return `yn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function getClientId(): string {
  let id = sessionStorage.getItem(KEY)
  if (!id) {
    id = newId()
    sessionStorage.setItem(KEY, id)
  }
  return id
}

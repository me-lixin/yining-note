/** Parse API timestamps. Naive values are treated as UTC (SQLite store). */
export function parseApiDate(iso: string | Date | number): Date {
  if (iso instanceof Date) return iso
  if (typeof iso === 'number') return new Date(iso)
  const s = String(iso).trim()
  if (!s) return new Date(NaN)
  // Already has timezone (Z or ±hh:mm)
  if (/[zZ]$/.test(s) || /[+-]\d{2}:\d{2}$/.test(s)) {
    return new Date(s)
  }
  // `2026-11-30 11:50:34` or `2026-11-30T11:50:34` → UTC
  const normalized = s.includes('T') ? s : s.replace(' ', 'T')
  return new Date(`${normalized}Z`)
}

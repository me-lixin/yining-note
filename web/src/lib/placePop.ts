/** Viewport-aware fixed menu placement (flip above when near bottom). */

export type PlacePopOpts = {
  width?: number
  /** Estimated height before the menu is measured. */
  estHeight?: number
  gap?: number
  /** `right` = align menu's right edge to anchor's right (note list). */
  align?: 'left' | 'right'
}

function verticalPlace(
  rect: DOMRect,
  height: number,
  gap: number,
): number {
  const below = rect.bottom + gap
  if (below + height <= window.innerHeight - 8) {
    return below
  }
  // Stick to the top of the button (same gap as below).
  return Math.max(8, rect.top - height - gap)
}

export function placeFixedMenu(
  anchor: HTMLElement,
  opts: PlacePopOpts = {},
): { top: number; left: number } {
  const width = opts.width ?? 220
  const estHeight = opts.estHeight ?? 160
  const gap = opts.gap ?? 4
  const align = opts.align ?? 'right'
  const rect = anchor.getBoundingClientRect()
  const left =
    align === 'left'
      ? Math.min(Math.max(8, rect.left), window.innerWidth - width - 8)
      : Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8)

  return { top: verticalPlace(rect, estHeight, gap), left }
}

/** After mount, re-place using the real menu size so the gap matches below/above. */
export function refineFixedMenu(
  pos: { top: number; left: number },
  menuEl: HTMLElement,
  anchor: HTMLElement,
  gap = 4,
): { top: number; left: number } {
  const h = menuEl.offsetHeight || 160
  const w = menuEl.offsetWidth || 220
  const rect = anchor.getBoundingClientRect()
  const top = verticalPlace(rect, h, gap)
  const left = Math.min(Math.max(8, pos.left), window.innerWidth - w - 8)
  return { top, left }
}

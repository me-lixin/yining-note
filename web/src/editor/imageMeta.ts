export type ImageAlign = 'left' | 'center' | 'right'

export type ImageMeta = {
  width: number // percent 20–100
  align: ImageAlign
  flip: boolean
  caption: string
}

const PREFIX = 'YN:'
const SEP = '|'

const DEFAULT: Omit<ImageMeta, 'caption'> = {
  width: 100,
  align: 'center',
  flip: false,
}

export function parseImageCaptionAttr(raw: string | null | undefined): ImageMeta {
  const text = raw ?? ''
  if (!text.startsWith(PREFIX)) {
    return { ...DEFAULT, caption: text }
  }
  const rest = text.slice(PREFIX.length)
  const bar = rest.indexOf(SEP)
  const jsonPart = bar >= 0 ? rest.slice(0, bar) : rest
  const caption = bar >= 0 ? rest.slice(bar + 1) : ''
  try {
    const data = JSON.parse(jsonPart) as { w?: number; a?: ImageAlign; f?: number }
    return {
      width: clampWidth(data.w ?? DEFAULT.width),
      align: data.a === 'left' || data.a === 'right' || data.a === 'center' ? data.a : 'center',
      flip: Boolean(data.f),
      caption,
    }
  } catch {
    return { ...DEFAULT, caption: text }
  }
}

export function serializeImageCaptionAttr(meta: ImageMeta): string {
  const payload = JSON.stringify({
    w: clampWidth(meta.width),
    a: meta.align,
    f: meta.flip ? 1 : 0,
  })
  return `${PREFIX}${payload}${SEP}${meta.caption}`
}

export function clampWidth(n: number): number {
  if (!Number.isFinite(n)) return 100
  return Math.min(100, Math.max(20, Math.round(n)))
}

/** Layout only — does not create toolbar/caption editors. */
export function applyImageLayout(host: HTMLElement, meta: ImageMeta): void {
  host.dataset.ynAlign = meta.align
  host.dataset.ynFlip = meta.flip ? '1' : '0'
  host.style.width = `${meta.width}%`
  host.style.maxWidth = '100%'
  host.style.float = meta.align === 'center' ? 'none' : meta.align
  host.style.marginLeft = meta.align === 'center' || meta.align === 'right' ? 'auto' : '0'
  host.style.marginRight = meta.align === 'center' || meta.align === 'left' ? 'auto' : '0'
  host.style.display = 'block'
  if (meta.align === 'left' || meta.align === 'right') {
    host.style.marginBottom = '8px'
    host.style.clear = 'none'
  } else {
    host.style.clear = 'both'
  }
  const wrap = host.querySelector('.image-wrapper') as HTMLElement | null
  if (wrap) {
    wrap.style.width = '100%'
    wrap.style.height = 'auto'
    wrap.style.overflow = 'visible'
  }
  const img = host.querySelector('.image-wrapper > img') as HTMLImageElement | null
  if (img) {
    img.style.transform = meta.flip ? 'scaleX(-1)' : ''
    img.style.width = '100%'
    // True proportional scale: width drives size, height follows natural aspect.
    // Never keep Crepe's fixed px height (that squashes/crops).
    img.style.height = 'auto'
    img.style.maxHeight = 'none'
    img.style.objectFit = 'contain'
    img.removeAttribute('height')
    delete img.dataset.height
  }
  // Always-visible clean caption under image (never leak YN: encoding).
  let display = host.querySelector('.yn-img-cap-display') as HTMLElement | null
  const text = meta.caption.trim()
  if (text) {
    if (!display) {
      display = document.createElement('div')
      display.className = 'yn-img-cap-display'
      display.contentEditable = 'false'
      host.append(display)
    }
    if (display.textContent !== text) display.textContent = text
    display.hidden = false
  } else if (display) {
    display.hidden = true
    display.textContent = ''
  }
}

/** @deprecated use applyImageLayout */
export const applyImageChrome = applyImageLayout

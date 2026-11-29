import type { EditorView } from '@milkdown/kit/prose/view'
import { NodeSelection, Plugin, TextSelection } from '@milkdown/kit/prose/state'
import {
  applyImageLayout,
  parseImageCaptionAttr,
  serializeImageCaptionAttr,
  type ImageAlign,
  type ImageMeta,
  clampWidth,
} from './imageMeta'
import { openImageViewer } from '@/lib/imageViewer'

type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

const HANDLES: HandleId[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

const CURSOR: Record<HandleId, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
}

const ORIGIN: Record<HandleId, string> = {
  nw: 'bottom right',
  n: 'bottom center',
  ne: 'bottom left',
  e: 'left center',
  se: 'top left',
  s: 'top center',
  sw: 'top right',
  w: 'right center',
}

function findPos(view: EditorView, host: HTMLElement): number | null {
  let found: number | null = null
  view.state.doc.descendants((node, pos) => {
    if (found != null) return false
    if (node.type.name !== 'image-block') return
    if (view.nodeDOM(pos) === host) found = pos
  })
  return found
}

function collectSources(view: EditorView): string[] {
  const out: string[] = []
  view.state.doc.descendants((n) => {
    if (n.type.name === 'image-block' && n.attrs.src) out.push(n.attrs.src as string)
  })
  return out
}

function syncLayouts(view: EditorView) {
  view.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'image-block') return
    const host = view.nodeDOM(pos) as HTMLElement | null
    if (!host) return
    applyImageLayout(host, parseImageCaptionAttr(node.attrs.caption as string))
  })
}

function writeMeta(view: EditorView, pos: number, patch: Partial<ImageMeta>) {
  const node = view.state.doc.nodeAt(pos)
  if (!node || node.type.name !== 'image-block') return
  const cur = parseImageCaptionAttr(node.attrs.caption as string)
  const next: ImageMeta = {
    width: patch.width ?? cur.width,
    align: patch.align ?? cur.align,
    flip: patch.flip ?? cur.flip,
    caption: patch.caption ?? cur.caption,
  }
  const attrs = {
    ...node.attrs,
    caption: serializeImageCaptionAttr(next),
    ratio: 1,
  }
  view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, attrs))
  const dom = view.nodeDOM(pos) as HTMLElement | null
  if (dom) applyImageLayout(dom, next)
}

function widthFromDelta(
  handle: HandleId,
  dx: number,
  dy: number,
  parentW: number,
  startW: number,
): number {
  let delta = 0
  if (handle === 'e' || handle === 'ne' || handle === 'se') delta = dx
  else if (handle === 'w' || handle === 'nw' || handle === 'sw') delta = -dx
  else if (handle === 's') delta = dy
  else if (handle === 'n') delta = -dy
  return clampWidth(startW + (delta / parentW) * 100)
}

function imageHostFromTarget(t: EventTarget | null): HTMLElement | null {
  const el = t as HTMLElement | null
  if (!el?.closest) return null
  const host = el.closest('.note-editor .milkdown-image-block') as HTMLElement | null
  if (!host?.querySelector('.image-wrapper img[src]')) return null
  return host
}

export function createImageChromePlugin(
  getView: () => EditorView | null,
  onSelectionChange?: () => void,
): Plugin {
  return new Plugin({
    view: (view) => {
      const onLoad = (e: Event) => {
        const img = e.target as HTMLElement | null
        if (!img || img.tagName !== 'IMG') return
        if (!img.closest('.milkdown-image-block')) return
        syncLayouts(view)
      }
      view.dom.addEventListener('load', onLoad, true)
      syncLayouts(view)
      return {
        update(v, prev) {
          if (!v.state.doc.eq(prev.doc)) syncLayouts(v)
          const selChanged = !v.state.selection.eq(prev.selection)
          if (selChanged) onSelectionChange?.()
        },
        destroy() {
          view.dom.removeEventListener('load', onLoad, true)
        },
      }
    },
  })
}

/**
 * Two independent chrome layers:
 * - tools: hover only, sits above the image
 * - ring/handles: click/NodeSelection only
 */
export function bindImageToolbar(
  root: HTMLElement,
  getView: () => EditorView | null,
): { destroy: () => void; syncSelection: () => void } {
  const tools = document.createElement('div')
  tools.className = 'yn-img-tools'
  tools.hidden = true
  tools.innerHTML = `
    <button type="button" data-act="preview" title="预览" aria-label="预览">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>
    </button>
    <button type="button" data-act="caption" title="添加说明" aria-label="添加说明">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-3.5 3.2c-.5.4-1.2.1-1.2-.5V5z"/><path d="M8 8h8M8 12h5"/></svg>
    </button>
    <span class="yn-img-sep"></span>
    <button type="button" data-act="left" title="左对齐" aria-label="左对齐">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M4 4h16v2H4V4zm0 5h10v2H4V9zm0 5h16v2H4v-2zm0 5h10v2H4v-2z"/></svg>
    </button>
    <button type="button" data-act="center" title="居中" aria-label="居中">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M4 4h16v2H4V4zm3 5h10v2H7V9zm-3 5h16v2H4v-2zm3 5h10v2H7v-2z"/></svg>
    </button>
    <button type="button" data-act="right" title="右对齐" aria-label="右对齐">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M4 4h16v2H4V4zm6 5h10v2H10V9zm-6 5h16v2H4v-2zm6 5h10v2H10v-2z"/></svg>
    </button>
    <span class="yn-img-sep"></span>
    <button type="button" data-act="delete" class="danger" title="删除" aria-label="删除">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M10 11v6M14 11v6M9 7V5h6v2M7 7l1 12h8l1-12"/></svg>
    </button>
  `

  const ring = document.createElement('div')
  ring.className = 'yn-img-ring'
  ring.hidden = true

  const handlesRoot = document.createElement('div')
  handlesRoot.className = 'yn-img-handles'
  handlesRoot.hidden = true
  const handleEls = {} as Record<HandleId, HTMLElement>
  for (const id of HANDLES) {
    const el = document.createElement('div')
    el.className = `yn-img-handle yn-img-handle-${id}`
    el.dataset.handle = id
    el.style.cursor = CURSOR[id]
    el.title = '拖动缩放'
    handlesRoot.append(el)
    handleEls[id] = el
  }

  const caption = document.createElement('div')
  caption.className = 'yn-img-caption'
  caption.contentEditable = 'true'
  caption.spellcheck = false
  caption.dataset.placeholder = '添加说明…'
  caption.hidden = true

  document.body.append(tools, ring, handlesRoot, caption)

  /** Hover target for toolbar only. */
  let hoverHost: HTMLElement | null = null
  let hoverPos: number | null = null
  /** Clicked / NodeSelection target for resize chrome only. */
  let selectedHost: HTMLElement | null = null
  let selectedPos: number | null = null
  let forceCaption = false
  let leaveTimer = 0
  let lastPointerX = 0
  let lastPointerY = 0
  let resizeRaf = 0
  let resizing: {
    handle: HandleId
    pos: number
    host: HTMLElement
    wrap: HTMLElement
    startX: number
    startY: number
    startW: number
    pendingW: number
  } | null = null

  function wrapOf(host: HTMLElement): HTMLElement {
    return (host.querySelector('.image-wrapper') as HTMLElement | null) || host
  }

  function layoutHandles(rect: DOMRect) {
    const half = 4
    ring.style.left = `${rect.left}px`
    ring.style.top = `${rect.top}px`
    ring.style.width = `${rect.width}px`
    ring.style.height = `${rect.height}px`

    const midX = rect.left + rect.width / 2 - half
    const midY = rect.top + rect.height / 2 - half
    const left = rect.left - half
    const right = rect.right - half
    const top = rect.top - half
    const bottom = rect.bottom - half

    const posMap: Record<HandleId, [number, number]> = {
      nw: [left, top],
      n: [midX, top],
      ne: [right, top],
      e: [right, midY],
      se: [right, bottom],
      s: [midX, bottom],
      sw: [left, bottom],
      w: [left, midY],
    }
    for (const id of HANDLES) {
      const [x, y] = posMap[id]
      handleEls[id].style.left = `${x}px`
      handleEls[id].style.top = `${y}px`
    }
  }

  /** Toolbar: hover only, ABOVE the image (never overlapping content). */
  function placeTools() {
    if (resizing) {
      tools.hidden = true
      return
    }
    if (!hoverHost || !root.contains(hoverHost)) {
      if (document.activeElement !== caption) {
        tools.hidden = true
        if (!forceCaption) caption.hidden = true
      }
      return
    }
    const rect = wrapOf(hoverHost).getBoundingClientRect()
    if (rect.width < 4) {
      tools.hidden = true
      return
    }
    tools.hidden = false
    const th = tools.offsetHeight || 36
    const tw = tools.offsetWidth || 260
    tools.style.left = `${Math.min(
      Math.max(8, rect.left + rect.width / 2 - tw / 2),
      window.innerWidth - tw - 8,
    )}px`
    // Flush against the image top — no gap (gap breaks hover handoff).
    tools.style.top = `${rect.top - th}px`

    const view = getView()
    const node = view && hoverPos != null ? view.state.doc.nodeAt(hoverPos) : null
    const meta = node
      ? parseImageCaptionAttr(node.attrs.caption as string)
      : { caption: '', width: 100, align: 'center' as const, flip: false }

    const editing = forceCaption || document.activeElement === caption
    caption.hidden = !editing
    if (editing) {
      const display = hoverHost.querySelector('.yn-img-cap-display') as HTMLElement | null
      if (display) display.hidden = true
      caption.style.left = `${rect.left}px`
      caption.style.width = `${rect.width}px`
      caption.style.top = `${rect.bottom + 6}px`
      if (document.activeElement !== caption) {
        caption.textContent = meta.caption
        caption.classList.toggle('is-empty', !meta.caption.trim())
      }
    }
  }

  /** Resize ring: selection only. */
  function placeSelection() {
    if (resizing) {
      layoutHandles(resizing.wrap.getBoundingClientRect())
      ring.hidden = false
      handlesRoot.hidden = false
      return
    }
    if (!selectedHost || !root.contains(selectedHost)) {
      ring.hidden = true
      handlesRoot.hidden = true
      return
    }
    const rect = wrapOf(selectedHost).getBoundingClientRect()
    if (rect.width < 4) {
      ring.hidden = true
      handlesRoot.hidden = true
      return
    }
    ring.hidden = false
    handlesRoot.hidden = false
    layoutHandles(rect)
  }

  function paint() {
    placeTools()
    placeSelection()
  }

  function syncSelectionFromView() {
    const view = getView()
    if (!view?.editable) {
      selectedHost = null
      selectedPos = null
      placeSelection()
      return
    }
    const sel = view.state.selection
    if (sel instanceof NodeSelection && sel.node.type.name === 'image-block') {
      const h = view.nodeDOM(sel.from) as HTMLElement | null
      if (h) {
        selectedHost = h
        selectedPos = sel.from
        applyImageLayout(h, parseImageCaptionAttr(sel.node.attrs.caption as string))
        placeSelection()
        return
      }
    }
    selectedHost = null
    selectedPos = null
    placeSelection()
  }

  function setHover(host: HTMLElement | null) {
    if (leaveTimer) {
      window.clearTimeout(leaveTimer)
      leaveTimer = 0
    }
    if (!host) {
      hoverHost = null
      hoverPos = null
      if (document.activeElement !== caption) {
        forceCaption = false
        caption.hidden = true
      }
      placeTools()
      return
    }
    const view = getView()
    if (!view) return
    const p = findPos(view, host)
    if (p == null) return
    hoverHost = host
    hoverPos = p
    applyImageLayout(host, parseImageCaptionAttr(view.state.doc.nodeAt(p)?.attrs.caption as string))
    placeTools()
  }

  function pointInRect(r: DOMRect, x: number, y: number) {
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
  }

  /** Image + toolbar (+ caption when open) share one hover zone. */
  function inHoverZone(x: number, y: number): boolean {
    if (!hoverHost || !root.contains(hoverHost)) return false
    if (pointInRect(wrapOf(hoverHost).getBoundingClientRect(), x, y)) return true
    if (pointInRect(hoverHost.getBoundingClientRect(), x, y)) return true
    if (!tools.hidden && pointInRect(tools.getBoundingClientRect(), x, y)) return true
    if (!caption.hidden && pointInRect(caption.getBoundingClientRect(), x, y)) return true
    return false
  }

  function scheduleLeave() {
    if (leaveTimer) window.clearTimeout(leaveTimer)
    leaveTimer = window.setTimeout(() => {
      leaveTimer = 0
      if (document.activeElement === caption) return
      if (inHoverZone(lastPointerX, lastPointerY)) return
      const over = document.elementFromPoint(lastPointerX, lastPointerY)
      if (
        over?.closest?.(
          '.yn-img-tools, .yn-img-caption, .note-editor .milkdown-image-block',
        )
      ) {
        return
      }
      setHover(null)
    }, 120)
  }

  function onPointerOver(e: PointerEvent) {
    lastPointerX = e.clientX
    lastPointerY = e.clientY
    const t = e.target as HTMLElement | null
    if (t?.closest('.yn-img-tools, .yn-img-caption')) {
      if (leaveTimer) {
        window.clearTimeout(leaveTimer)
        leaveTimer = 0
      }
      return
    }
    if (t?.closest('.yn-img-handles, .yn-img-ring, .yn-img-handle')) return
    const h = imageHostFromTarget(t)
    if (h) {
      setHover(h)
      return
    }
    // Moving across empty chrome (or off image) — keep tools if still in zone.
    if (hoverHost && inHoverZone(e.clientX, e.clientY)) {
      if (leaveTimer) {
        window.clearTimeout(leaveTimer)
        leaveTimer = 0
      }
      return
    }
    if (hoverHost) scheduleLeave()
  }

  function onPointerOut(e: PointerEvent) {
    lastPointerX = e.clientX
    lastPointerY = e.clientY
    const related = e.relatedTarget as HTMLElement | null
    if (related?.closest?.('.yn-img-tools, .yn-img-caption, .note-editor .milkdown-image-block')) {
      return
    }
    scheduleLeave()
  }

  function onToolsEnter() {
    if (leaveTimer) {
      window.clearTimeout(leaveTimer)
      leaveTimer = 0
    }
  }

  function onToolsLeave(e: PointerEvent) {
    lastPointerX = e.clientX
    lastPointerY = e.clientY
    const related = e.relatedTarget as HTMLElement | null
    if (related?.closest?.('.note-editor .milkdown-image-block, .yn-img-caption')) return
    scheduleLeave()
  }

  function onRootClick(e: MouseEvent) {
    const t = e.target as HTMLElement | null
    if (!t || t.closest('.yn-img-tools, .yn-img-handles, .yn-img-ring, .yn-img-caption')) return
    const view = getView()
    if (!view?.editable) return
    const host = imageHostFromTarget(t)
    if (!host) {
      const sel = view.state.selection
      if (sel instanceof NodeSelection && sel.node.type.name === 'image-block') {
        const $pos = view.state.doc.resolve(Math.min(sel.from, view.state.doc.content.size))
        view.dispatch(view.state.tr.setSelection(TextSelection.near($pos, -1)))
      }
      selectedHost = null
      selectedPos = null
      placeSelection()
      return
    }
    const p = findPos(view, host)
    if (p == null) return
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, p)))
    selectedHost = host
    selectedPos = p
    placeSelection()
  }

  function onDblClick(e: MouseEvent) {
    const host = imageHostFromTarget(e.target)
    if (!host) return
    const view = getView()
    if (!view) return
    const p = findPos(view, host)
    if (p == null) return
    e.preventDefault()
    const node = view.state.doc.nodeAt(p)
    if (!node) return
    const meta = parseImageCaptionAttr(node.attrs.caption as string)
    openImageViewer(node.attrs.src as string, meta.caption, collectSources(view))
  }

  function onToolsClick(e: MouseEvent) {
    const btn = (e.target as HTMLElement | null)?.closest('button[data-act]') as HTMLButtonElement | null
    const pos = hoverPos ?? selectedPos
    if (!btn || pos == null) return
    e.preventDefault()
    e.stopPropagation()
    const view = getView()
    if (!view) return
    const node = view.state.doc.nodeAt(pos)
    if (!node) return
    const meta = parseImageCaptionAttr(node.attrs.caption as string)
    const act = btn.dataset.act
    if (act === 'preview') {
      openImageViewer(node.attrs.src as string, meta.caption, collectSources(view))
      return
    }
    if (act === 'caption') {
      forceCaption = true
      caption.hidden = false
      caption.textContent = meta.caption
      caption.classList.toggle('is-empty', !meta.caption.trim())
      placeTools()
      caption.focus()
      return
    }
    if (act === 'left' || act === 'center' || act === 'right') {
      writeMeta(view, pos, { align: act as ImageAlign })
      paint()
      return
    }
    if (act === 'delete') {
      view.dispatch(view.state.tr.delete(pos, pos + node.nodeSize))
      hoverHost = null
      hoverPos = null
      selectedHost = null
      selectedPos = null
      forceCaption = false
      tools.hidden = true
      caption.hidden = true
      ring.hidden = true
      handlesRoot.hidden = true
    }
  }

  function onCaptionBlur() {
    const view = getView()
    const pos = hoverPos ?? selectedPos
    if (!view || pos == null) return
    const text = (caption.textContent || '').replace(/\u00a0/g, ' ').trim()
    caption.classList.toggle('is-empty', !text)
    if (!text) forceCaption = false
    writeMeta(view, pos, { caption: text })
    paint()
  }

  function onCaptionKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      caption.blur()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      caption.blur()
    }
  }

  function onHandleDown(e: PointerEvent) {
    const el = (e.target as HTMLElement | null)?.closest('[data-handle]') as HTMLElement | null
    const handle = el?.dataset.handle as HandleId | undefined
    if (!handle || selectedPos == null || !selectedHost) return
    const view = getView()
    if (!view?.editable) return
    const node = view.state.doc.nodeAt(selectedPos)
    if (!node) return
    e.preventDefault()
    e.stopPropagation()
    const meta = parseImageCaptionAttr(node.attrs.caption as string)
    const wrap = wrapOf(selectedHost)
    applyImageLayout(selectedHost, meta)
    wrap.style.transformOrigin = ORIGIN[handle]
    wrap.style.willChange = 'transform'
    tools.hidden = true
    caption.hidden = true
    resizing = {
      handle,
      pos: selectedPos,
      host: selectedHost,
      wrap,
      startX: e.clientX,
      startY: e.clientY,
      startW: meta.width,
      pendingW: meta.width,
    }
    el.setPointerCapture(e.pointerId)
  }

  function onHandleMove(e: PointerEvent) {
    lastPointerX = e.clientX
    lastPointerY = e.clientY
    if (hoverHost && !tools.hidden && leaveTimer && inHoverZone(e.clientX, e.clientY)) {
      window.clearTimeout(leaveTimer)
      leaveTimer = 0
    }
    if (!resizing) return
    const parentW = resizing.host.parentElement?.clientWidth || resizing.host.clientWidth
    resizing.pendingW = widthFromDelta(
      resizing.handle,
      e.clientX - resizing.startX,
      e.clientY - resizing.startY,
      parentW,
      resizing.startW,
    )
    if (resizeRaf) return
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0
      if (!resizing) return
      const s = resizing.pendingW / Math.max(1, resizing.startW)
      resizing.wrap.style.transform = `scale(${s})`
      layoutHandles(resizing.wrap.getBoundingClientRect())
    })
  }

  function onHandleUp() {
    if (!resizing) return
    if (resizeRaf) {
      cancelAnimationFrame(resizeRaf)
      resizeRaf = 0
    }
    const view = getView()
    const { pos: p, wrap, pendingW } = resizing
    wrap.style.transform = ''
    wrap.style.willChange = ''
    resizing = null
    if (!view) return
    writeMeta(view, p, { width: clampWidth(pendingW) })
    paint()
  }

  function onScrollOrResize() {
    paint()
  }

  root.addEventListener('pointerover', onPointerOver)
  root.addEventListener('pointerout', onPointerOut)
  root.addEventListener('click', onRootClick)
  root.addEventListener('dblclick', onDblClick)
  tools.addEventListener('pointerenter', onToolsEnter)
  tools.addEventListener('pointerleave', onToolsLeave)
  tools.addEventListener('click', onToolsClick)
  caption.addEventListener('blur', onCaptionBlur)
  caption.addEventListener('keydown', onCaptionKey)
  handlesRoot.addEventListener('pointerdown', onHandleDown)
  window.addEventListener('pointermove', onHandleMove)
  window.addEventListener('pointerup', onHandleUp)
  window.addEventListener('scroll', onScrollOrResize, true)
  window.addEventListener('resize', onScrollOrResize)

  // Clear hover tools + selection chrome when clicking title / outside image.
  const onDocPointerDown = (e: PointerEvent) => {
    const t = e.target as HTMLElement | null
    if (!t) return
    if (t.closest('.yn-img-tools, .yn-img-handles, .yn-img-ring, .yn-img-caption')) return
    if (t.closest('.note-editor .milkdown-image-block')) return
    setHover(null)
    // Clicked outside any image (title, empty editor, etc.) → drop resize chrome.
    const view = getView()
    const sel = view?.state.selection
    if (view && sel instanceof NodeSelection && sel.node.type.name === 'image-block') {
      const $pos = view.state.doc.resolve(Math.min(sel.from, view.state.doc.content.size))
      view.dispatch(view.state.tr.setSelection(TextSelection.near($pos, -1)))
    }
    selectedHost = null
    selectedPos = null
    placeSelection()
  }
  document.addEventListener('pointerdown', onDocPointerDown, true)

  requestAnimationFrame(() => {
    const v = getView()
    if (v) syncLayouts(v)
    syncSelectionFromView()
  })

  return {
    syncSelection: syncSelectionFromView,
    destroy: () => {
      if (leaveTimer) window.clearTimeout(leaveTimer)
      root.removeEventListener('pointerover', onPointerOver)
      root.removeEventListener('pointerout', onPointerOut)
      root.removeEventListener('click', onRootClick)
      root.removeEventListener('dblclick', onDblClick)
      tools.removeEventListener('pointerenter', onToolsEnter)
      tools.removeEventListener('pointerleave', onToolsLeave)
      tools.removeEventListener('click', onToolsClick)
      caption.removeEventListener('blur', onCaptionBlur)
      caption.removeEventListener('keydown', onCaptionKey)
      handlesRoot.removeEventListener('pointerdown', onHandleDown)
      window.removeEventListener('pointermove', onHandleMove)
      window.removeEventListener('pointerup', onHandleUp)
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
      document.removeEventListener('pointerdown', onDocPointerDown, true)
      tools.remove()
      ring.remove()
      handlesRoot.remove()
      caption.remove()
    },
  }
}

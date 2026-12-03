import { Crepe } from '@milkdown/crepe'
import { editorViewCtx, remarkStringifyOptionsCtx } from '@milkdown/kit/core'
import type { Ctx } from '@milkdown/kit/ctx'
import { uploadConfig } from '@milkdown/kit/plugin/upload'
import type { Node as PmNode, Schema, Slice } from '@milkdown/kit/prose/model'
import type { EditorView } from '@milkdown/kit/prose/view'
import { Plugin } from '@milkdown/kit/prose/state'
import { Decoration } from '@milkdown/kit/prose/view'
import { $prose, replaceAll } from '@milkdown/kit/utils'
import { crepeZhFeatureConfigs, type MilkdownUpload } from './crepeZh'
import { bindImageToolbar, createImageChromePlugin } from './imageToolbar'
import { bindSlashMenuTabs } from './slashMenuTabs'
import {
  isActionActive,
  runEditorAction,
  type EditorActionId,
} from './editorActions'
import {
  createAppShortcutPlugin,
  createLeadingEmptyBackspacePlugin,
  remappedInlineCodeKeymap,
} from './shortcuts'
import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'

export type { MilkdownUpload }

export interface MilkdownEditor {
  getMarkdown: () => string
  setMarkdown: (markdown: string) => void
  setReadonly: (value: boolean) => void
  onUserEdit: (callback: () => void) => void
  runAction: (id: EditorActionId) => Promise<void>
  isActionActive: (id: EditorActionId) => boolean
  focus: () => void
  destroy: () => void
}

/** Cells only allow `paragraph` — resolve a pos inside that paragraph for inline images. */
function resolveTableInlinePos(view: EditorView, pos: number): number | null {
  try {
    const $pos = view.state.doc.resolve(Math.max(0, Math.min(pos, view.state.doc.content.size)))
    for (let d = $pos.depth; d > 0; d--) {
      const node = $pos.node(d)
      if (node.type.name !== 'table_cell' && node.type.name !== 'table_header') continue
      if ($pos.depth > d && $pos.parent.inlineContent) return $pos.pos
      const cellPos = $pos.before(d)
      let offset = cellPos + 1
      for (let i = 0; i < node.childCount; i++) {
        const child = node.child(i)
        if (child.inlineContent || child.type.name === 'paragraph') {
          return offset + 1
        }
        offset += child.nodeSize
      }
      return offset
    }
  } catch {
    // ignore
  }
  return null
}

function selectionInTable(view: EditorView, pos: number): boolean {
  return resolveTableInlinePos(view, pos) != null
}

function collectImageSrcs(slice: Slice): string[] {
  const srcs: string[] = []
  slice.content.descendants((n) => {
    if (
      (n.type.name === 'image-block' || n.type.name === 'image') &&
      typeof n.attrs.src === 'string' &&
      n.attrs.src
    ) {
      srcs.push(n.attrs.src as string)
    }
  })
  return srcs
}

function inlineImageNodes(schema: Schema, srcs: string[]): PmNode[] {
  const image = schema.nodes.image
  if (!image) return []
  return srcs.map((src) => image.createAndFill({ src })!).filter(Boolean)
}

/** Convert dragged image-block → inline image when dropping into a table cell. */
function createTableImageDropPlugin(): Plugin {
  return new Plugin({
    props: {
      handleDrop(view, event, slice, moved) {
        if (!(event instanceof DragEvent)) return false
        // File drops are handled by milkdown upload plugin.
        if (event.dataTransfer?.files?.length) return false
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
        if (!coords) return false
        const insertPos = resolveTableInlinePos(view, coords.pos)
        if (insertPos == null) return false
        const srcs = collectImageSrcs(slice)
        if (!srcs.length) return false
        const nodes = inlineImageNodes(view.state.schema, srcs)
        if (!nodes.length) return false
        event.preventDefault()
        let tr = view.state.tr
        if (moved) {
          tr = tr.deleteSelection()
        }
        const mapped = tr.mapping.map(insertPos)
        tr = tr.insert(mapped, nodes)
        view.dispatch(tr.scrollIntoView())
        return true
      },
      handlePaste(view, event, slice) {
        if (!(event instanceof ClipboardEvent)) return false
        // File paste → upload plugin.
        if (event.clipboardData?.files?.length) return false
        const insertPos = resolveTableInlinePos(view, view.state.selection.from)
        if (insertPos == null) return false
        const srcs = collectImageSrcs(slice)
        // Only intercept when paste would otherwise try to put a block image in a cell.
        if (!srcs.length) return false
        let hasBlock = false
        slice.content.descendants((n) => {
          if (n.type.name === 'image-block') hasBlock = true
        })
        if (!hasBlock) return false
        const nodes = inlineImageNodes(view.state.schema, srcs)
        if (!nodes.length) return false
        event.preventDefault()
        view.dispatch(view.state.tr.insert(insertPos, nodes).scrollIntoView())
        return true
      },
    },
  })
}

export async function createMilkdown(options: {
  root: HTMLElement
  upload: MilkdownUpload
  defaultValue?: string
  /** Narrow / mobile: no slash menu, no bubble toolbar. */
  compactChrome?: boolean
}): Promise<MilkdownEditor> {
  const { root, upload, defaultValue = '', compactChrome = false } = options
  const listeners: Array<() => void> = []
  let loading = false
  let unbindTabs: (() => void) | null = null
  let unbindImgBar: (() => void) | null = null
  let syncImgSelection: (() => void) | null = null
  let viewRef: EditorView | null = null
  let latestCtx: Ctx | null = null

  const featureConfigs = crepeZhFeatureConfigs(upload)
  if (compactChrome) {
    featureConfigs[Crepe.Feature.Placeholder] = {
      text: '输入正文，使用底部工具栏插入内容…',
      mode: 'block',
    }
  }

  const crepe = new Crepe({
    root,
    defaultValue: '',
    features: {
      [Crepe.Feature.Latex]: false,
      [Crepe.Feature.ImageBlock]: true,
      [Crepe.Feature.Toolbar]: !compactChrome,
      [Crepe.Feature.BlockEdit]: !compactChrome,
    },
    featureConfigs,
  })

  const userEdit = $prose(
    () =>
      new Plugin({
        view: (view) => {
          viewRef = view
          return {
            update(v, prevState) {
              viewRef = v
              if (!loading && !v.state.doc.eq(prevState.doc)) {
                listeners.forEach((fn) => fn())
              }
            },
            destroy() {
              if (viewRef === view) viewRef = null
            },
          }
        },
      }),
  )

  const imageChrome = $prose(() =>
    createImageChromePlugin(
      () => viewRef,
      () => syncImgSelection?.(),
    ),
  )
  const tableImageDrop = $prose(() => createTableImageDropPlugin())
  const appShortcuts = createAppShortcutPlugin(() => upload)
  const leadingEmptyBackspace = createLeadingEmptyBackspacePlugin()

  let pendingBox: HTMLElement | null = null
  crepe.editor
    .use(userEdit)
    .use(imageChrome)
    .use(tableImageDrop)
    .use(leadingEmptyBackspace)
    .use(appShortcuts)
    .config(remappedInlineCodeKeymap())
    .config((ctx) => {
    latestCtx = ctx
    ctx.update(remarkStringifyOptionsCtx, (prev) => ({
      ...prev,
      bullet: '-' as const,
      rule: '-' as const,
    }))
    ctx.update(uploadConfig.key, (prev) => ({
      ...prev,
      uploadWidgetFactory: (pos, spec) => {
        const box = document.createElement('span')
        box.className = 'upload-preview'
        pendingBox = box
        return Decoration.widget(pos, box, spec)
      },
      enableHtmlFileUploader: true,
      getInsertPos: (event, _ctx, defaultPos) => {
        const view = viewRef
        if (!view) return defaultPos
        let raw = defaultPos
        if (event instanceof DragEvent) {
          raw =
            view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? defaultPos
        }
        return resolveTableInlinePos(view, raw) ?? raw
      },
      uploader: async (files, schema, _ctx, insertPos) => {
        const box = pendingBox
        pendingBox = null
        const images = Array.from(files).filter((file) => file.type.startsWith('image/'))
        for (const file of images) {
          const img = document.createElement('img')
          img.src = URL.createObjectURL(file)
          box?.append(img)
        }
        try {
          const urls = await Promise.all(images.map(upload))
          const view = viewRef
          const inTable = view ? selectionInTable(view, insertPos) : false
          // Table cells only accept paragraph → must use inline `image`, not image-block.
          if (inTable && schema.nodes.image) {
            return inlineImageNodes(schema, urls)
          }
          const block = schema.nodes['image-block']
          if (block) {
            return urls.map((src) => block.createAndFill({ src })!)
          }
          return inlineImageNodes(schema, urls)
        } catch (error) {
          box?.classList.add('is-failed')
          throw error
        }
      },
    }))
    })

  await crepe.create()
  if (!compactChrome) {
    unbindTabs = bindSlashMenuTabs(root)
  }
  const imgBar = bindImageToolbar(root, () => viewRef)
  unbindImgBar = imgBar.destroy
  syncImgSelection = imgBar.syncSelection

  const withCtx = <T>(fn: (ctx: Ctx) => T): T | undefined => {
    let result: T | undefined
    crepe.editor.action((ctx) => {
      latestCtx = ctx
      result = fn(ctx)
    })
    return result
  }

  const api: MilkdownEditor = {
    setMarkdown(markdown) {
      loading = true
      try {
        crepe.editor.action((ctx) => {
          latestCtx = ctx
          replaceAll(markdown, true)(ctx)
          const view = ctx.get(editorViewCtx)
          viewRef = view
          view.dispatch(view.state.tr)
        })
      } finally {
        loading = false
      }
    },
    getMarkdown: () => crepe.getMarkdown(),
    onUserEdit(callback) {
      listeners.push(callback)
    },
    setReadonly(value) {
      crepe.setReadonly(value)
    },
    async runAction(id) {
      let pending: Promise<void> = Promise.resolve()
      crepe.editor.action((ctx) => {
        latestCtx = ctx
        pending = runEditorAction(ctx, id, upload)
      })
      await pending
    },
    isActionActive(id) {
      return withCtx((ctx) => isActionActive(ctx, id)) ?? false
    },
    focus() {
      withCtx((ctx) => {
        ctx.get(editorViewCtx).focus()
      })
    },
    destroy() {
      unbindTabs?.()
      unbindTabs = null
      unbindImgBar?.()
      unbindImgBar = null
      syncImgSelection = null
      viewRef = null
      latestCtx = null
      void crepe.destroy()
    },
  }

  api.setMarkdown(defaultValue)

  return api
}

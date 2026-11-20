import { Crepe } from '@milkdown/crepe'
import { editorViewCtx, remarkStringifyOptionsCtx } from '@milkdown/kit/core'
import { uploadConfig } from '@milkdown/kit/plugin/upload'
import { Plugin } from '@milkdown/kit/prose/state'
import { Decoration } from '@milkdown/kit/prose/view'
import { $prose, replaceAll } from '@milkdown/kit/utils'
import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'

export type MilkdownUpload = (file: File) => Promise<string>

export interface MilkdownEditor {
  getMarkdown: () => string
  setMarkdown: (markdown: string) => void
  setReadonly: (value: boolean) => void
  onUserEdit: (callback: () => void) => void
  destroy: () => void
}

export async function createMilkdown(options: {
  root: HTMLElement
  upload: MilkdownUpload
  defaultValue?: string
}): Promise<MilkdownEditor> {
  const { root, upload, defaultValue = '' } = options
  const listeners: Array<() => void> = []
  let loading = false

  const crepe = new Crepe({
    root,
    defaultValue: '',
    features: {
      [Crepe.Feature.Latex]: false,
      [Crepe.Feature.ImageBlock]: false,
    },
  })

  const userEdit = $prose(
    () =>
      new Plugin({
        view: () => ({
          update(view, prevState) {
            if (!loading && !view.state.doc.eq(prevState.doc)) {
              listeners.forEach((fn) => fn())
            }
          },
        }),
      }),
  )

  let pendingBox: HTMLElement | null = null
  crepe.editor.use(userEdit).config((ctx) => {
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
      uploader: async (files, schema) => {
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
          return urls.map((src) => schema.nodes['image']!.createAndFill({ src })!)
        } catch (error) {
          box?.classList.add('is-failed')
          throw error
        }
      },
    }))
  })

  await crepe.create()

  const api: MilkdownEditor = {
    setMarkdown(markdown) {
      loading = true
      try {
        crepe.editor.action((ctx) => {
          replaceAll(markdown, true)(ctx)
          const view = ctx.get(editorViewCtx)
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
    destroy() {
      void crepe.destroy()
    },
  }

  // Always run setMarkdown so loading + empty-tr digests Crepe trailing paragraph,
  // including empty notes (otherwise open marks dirty).
  api.setMarkdown(defaultValue)

  return api
}

import { Crepe } from '@milkdown/crepe'
import { editorViewCtx, remarkStringifyOptionsCtx } from '@milkdown/kit/core'
import { uploadConfig } from '@milkdown/kit/plugin/upload'
import { Plugin } from '@milkdown/kit/prose/state'
import { Decoration } from '@milkdown/kit/prose/view'
import { $prose, replaceAll } from '@milkdown/kit/utils'
import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'
import type { CreateEditor } from './adapter'

export const createEditor: CreateEditor = async ({ root, upload }) => {
  const listeners: Array<() => void> = []
  let loading = false

  const crepe = new Crepe({
    root,
    defaultValue: '',
    features: {
      // 第一版不做数学公式
      [Crepe.Feature.Latex]: false,
      // ImageBlock 会把图片的替代文字改写成缩放比例（![截图] 变成 ![1.00]），往返有损，所以关掉
      [Crepe.Feature.ImageBlock]: false,
    },
  })

  // 用户编辑的判定：文档发生变化，且不是 setMarkdown 引起的
  const userEdit = $prose(
    () =>
      new Plugin({
        view: () => ({
          update(view, prevState) {
            if (!loading && !view.state.doc.eq(prevState.doc)) listeners.forEach((fn) => fn())
          },
        }),
      }),
  )

  let pendingBox: HTMLElement | null = null
  crepe.editor.use(userEdit).config((ctx) => {
    // 输出时沿用最常见的写法，减少与原文的差异
    ctx.update(remarkStringifyOptionsCtx, (prev) => ({ ...prev, bullet: '-' as const, rule: '-' as const }))
    // 粘贴或拖入图片：先显示本地预览，后台上传，成功后换成正式的图片节点。
    // 预览是装饰而不是文档内容，所以上传完成前不会出现在 getMarkdown() 的结果里。
    ctx.update(uploadConfig.key, (prev) => ({
      ...prev,
      uploadWidgetFactory: (pos, spec) => {
        const box = document.createElement('span')
        box.className = 'upload-preview'
        pendingBox = box
        return Decoration.widget(pos, box, spec)
      },
      // 上传插件创建完占位装饰后会立刻同步调用这里，所以 pendingBox 就是这次上传的占位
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

  return {
    setMarkdown(markdown) {
      loading = true
      try {
        crepe.editor.action((ctx) => {
          replaceAll(markdown, true)(ctx)
          // 让 Crepe 的 trailing 插件在 loading 窗口内把空尾段落补上，
          // 否则它会在下一次任意事务（或第一次点击）里才补，被当成用户编辑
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
}

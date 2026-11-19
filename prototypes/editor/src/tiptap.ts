import { Editor } from '@tiptap/core'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import { Image } from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import { Markdown } from '@tiptap/markdown'
import { StarterKit } from '@tiptap/starter-kit'
import { common, createLowlight } from 'lowlight'
import type { CreateEditor } from './adapter'
import './tiptap.css'

const lowlight = createLowlight(common)

// Tiptap 的代码块没有自带界面，这里加一个最简单的语言下拉框
const CodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('div')
      dom.className = 'code-block'
      const select = document.createElement('select')
      select.contentEditable = 'false'
      for (const language of ['', ...lowlight.listLanguages()]) select.add(new Option(language || '纯文本', language))
      select.value = node.attrs.language ?? ''
      select.addEventListener('change', () => {
        const pos = getPos()
        if (pos === undefined) return
        editor.view.dispatch(editor.view.state.tr.setNodeAttribute(pos, 'language', select.value || null))
      })
      const pre = document.createElement('pre')
      const code = document.createElement('code')
      pre.append(code)
      dom.append(select, pre)
      return {
        dom,
        contentDOM: code,
        update(updated) {
          if (updated.type !== node.type) return false
          select.value = updated.attrs.language ?? ''
          return true
        },
        stopEvent: (event) => event.target === select,
        ignoreMutation: (mutation) => mutation.target === select || select.contains(mutation.target),
      }
    }
  },
})

export const createEditor: CreateEditor = async ({ root, upload }) => {
  const listeners: Array<() => void> = []

  // 粘贴或拖入图片：先插入本地预览，后台上传，成功后把地址换成正式地址。
  // 预览是真实的图片节点，所以上传完成前 getMarkdown() 的结果里会带着 blob: 地址。
  const insertImages = (files: File[], pos: number) => {
    for (const file of files) {
      const preview = URL.createObjectURL(file)
      editor.commands.insertContentAt(pos, { type: 'image', attrs: { src: preview } })
      const patch = (attrs: Record<string, string>) => {
        editor.state.doc.descendants((node, nodePos) => {
          if (node.type.name !== 'image' || node.attrs.src !== preview) return true
          editor.view.dispatch(editor.state.tr.setNodeMarkup(nodePos, undefined, { ...node.attrs, ...attrs }))
          return false
        })
      }
      upload(file).then(
        (src) => patch({ src }),
        () => patch({ title: '上传失败' }),
      )
    }
  }
  const imagesOf = (data: DataTransfer | null) =>
    Array.from(data?.files ?? []).filter((file) => file.type.startsWith('image/'))

  const editor = new Editor({
    element: root,
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      CodeBlock.configure({ lowlight, enableTabIndentation: true, tabSize: 4 }),
      Image,
      TableKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Markdown,
    ],
    content: '',
    contentType: 'markdown',
    editorProps: {
      handlePaste(view, event) {
        const images = imagesOf(event.clipboardData)
        if (!images.length) return false
        insertImages(images, view.state.selection.from)
        return true
      },
      handleDrop(view, event) {
        const images = imagesOf(event.dataTransfer)
        if (!images.length) return false
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.from
        insertImages(images, pos)
        return true
      },
    },
    // setMarkdown 用了 emitUpdate: false，所以这里收到的都是用户编辑
    onUpdate: () => listeners.forEach((fn) => fn()),
  })

  return {
    setMarkdown(markdown) {
      editor.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false })
    },
    getMarkdown: () => editor.getMarkdown(),
    onUserEdit(callback) {
      listeners.push(callback)
    },
    setReadonly(value) {
      editor.setEditable(!value, false)
    },
    destroy() {
      editor.destroy()
    },
  }
}

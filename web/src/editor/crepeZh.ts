import { Crepe } from '@milkdown/crepe'
import { commandsCtx, editorViewCtx } from '@milkdown/kit/core'
import { imageBlockSchema } from '@milkdown/kit/component/image-block'
import { Fragment, Slice } from '@milkdown/kit/prose/model'
import {
  addBlockTypeCommand,
  clearTextInCurrentBlockCommand,
  selectTextNearPosCommand,
} from '@milkdown/kit/preset/commonmark'
import { createTable } from '@milkdown/kit/preset/gfm'
import { pickTableSize } from './tableSizePicker'

type CrepeFeatures = NonNullable<ConstructorParameters<typeof Crepe>[0]['featureConfigs']>

export type MilkdownUpload = (file: File) => Promise<string>

/**
 * 见图知意：只用 fill + evenodd 镂空（stroke 会被菜单 CSS 填成实心块）。
 */
const icon = {
  text: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M5 4h14v2.2H13.2V20h-2.4V6.2H5V4z"/></svg>`,
  h1: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5h2.4v5.2H10V5h2.4v14H10v-6.4H5.4V19H3V5zm13.2 0h2.2v5.6h.2L21 5h2.5l-3.2 6.2L23.8 19h-2.6l-2.4-5.4h-.2V19h-2.4V5z"/></svg>`,
  h2: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5h2.4v5.2H10V5h2.4v14H10v-6.4H5.4V19H3V5zm12.6 0H22v2.2h-4v2.4h2.4c1.7 0 2.8 1 2.8 2.7V19h-7.2v-2.2h4.8v-2.8h-2.6c-1.8 0-2.8-1.1-2.8-2.9V5z"/></svg>`,
  h3: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5h2.4v5.2H10V5h2.4v14H10v-6.4H5.4V19H3V5zm12.8 0h6.2v2.2h-3.8v2.2h2.4c1.5 0 2.5.9 2.5 2.3 0 .8-.4 1.5-1 1.8 1.1.4 1.7 1.4 1.7 2.6 0 1.9-1.5 3.3-3.8 3.3H15.8v-2.2h3.5c1 0 1.6-.6 1.6-1.4s-.6-1.4-1.6-1.4h-2.2v-2.2h2c.9 0 1.4-.5 1.4-1.2s-.5-1.2-1.4-1.2h-2.5V5z"/></svg>`,
  quote: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6.8 17.2c.6 0 1.1-.3 1.4-.9l1.7-3.4c.2-.3.3-.7.3-1.1V7.5c0-.7-.5-1.2-1.2-1.2H4.7c-.7 0-1.2.5-1.2 1.2v4.2c0 .7.5 1.2 1.2 1.2h2.2L5.7 15.5c-.5 1 .2 1.7 1.1 1.7zm10.2 0c.6 0 1.1-.3 1.4-.9l1.7-3.4c.2-.3.3-.7.3-1.1V7.5c0-.7-.5-1.2-1.2-1.2h-4.3c-.7 0-1.2.5-1.2 1.2v4.2c0 .7.5 1.2 1.2 1.2h2.2l-1.2 2.6c-.5 1 .2 1.7 1.1 1.7z"/></svg>`,
  divider: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M3 11h18v2H3v-2z"/><path d="M7 7h2v10H7V7zm8 0h2v10h-2V7z" opacity=".35"/></svg>`,
  bullet: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="7" r="1.7"/><circle cx="6" cy="12" r="1.7"/><circle cx="6" cy="17" r="1.7"/><rect x="10" y="6" width="11" height="2" rx="1"/><rect x="10" y="11" width="11" height="2" rx="1"/><rect x="10" y="16" width="11" height="2" rx="1"/></svg>`,
  ordered: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M5 4.8h1.4V9H5V4.8zM4.2 10.6h3v1.6H6l1.5 2.2v.2H4.3v-1.5h1.4L4.2 11v-.4zm1.2 5.2H6.8V20H5.4v-4.2z"/><rect x="11" y="5.5" width="10" height="2" rx="1"/><rect x="11" y="11" width="10" height="2" rx="1"/><rect x="11" y="16.5" width="10" height="2" rx="1"/></svg>`,
  task: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M4 4h7v7H4V4zm1.5 1.5v4h4v-4h-4zm1.1 2.1l1.1 1.1 2.2-2.2.9.9-3.1 3.1-2-.9.9-2zM13.5 6H21v2h-7.5V6zM4 13h7v7H4v-7zm1.5 1.5v4h4v-4h-4zM13.5 15.5H21v2h-7.5v-2z"/></svg>`,
  // 相框 + 山 + 太阳 —— 镂空外框，绝不是实心块
  image: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5zm2 0v14h14V5H5z"/><circle cx="9" cy="9" r="1.8"/><path d="M5 17.5 9.2 12l3 3 3.3-3.8L19 17.5H5z"/></svg>`,
  code: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8.2 6.5 2.8 12l5.4 5.5 1.5-1.5L5.8 12l3.9-4zM15.8 6.5l-1.5 1.5L18.2 12l-3.9 4 1.5 1.5L21.2 12z"/></svg>`,
  // 表格九宫格线框
  table: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M3 4h18v16H3V4zm2 2v3h5V6H5zm7 0v3h7V6h-7zM5 11v3h5v-3H5zm7 0v3h7v-3h-7zM5 16v2h5v-2H5zm7 0v2h7v-2h-7z"/></svg>`,
}

function pickImages(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.multiple = true
    input.style.display = 'none'
    document.body.append(input)
    input.addEventListener(
      'change',
      () => {
        const files = Array.from(input.files ?? []).filter((f) => f.type.startsWith('image/'))
        input.remove()
        resolve(files)
      },
      { once: true },
    )
    input.addEventListener(
      'cancel',
      () => {
        input.remove()
        resolve([])
      },
      { once: true },
    )
    input.click()
  })
}

/** Chinese UI strings for Crepe, aligned with Yuque-style insert menu. */
export function crepeZhFeatureConfigs(upload: MilkdownUpload): CrepeFeatures {
  return {
    [Crepe.Feature.Placeholder]: {
      text: '输入正文，按 / 插入内容…',
      mode: 'block',
    },
    [Crepe.Feature.BlockEdit]: {
      slashMenu: {
        floatingUIOptions: {
          strategy: 'fixed',
        },
      },
      textGroup: {
        label: '文字',
        text: { label: '正文', icon: icon.text },
        h1: { label: '一级标题', icon: icon.h1 },
        h2: { label: '二级标题', icon: icon.h2 },
        h3: { label: '三级标题', icon: icon.h3 },
        h4: null,
        h5: null,
        h6: null,
        quote: { label: '引用', icon: icon.quote },
        divider: { label: '分割线', icon: icon.divider },
      },
      listGroup: {
        label: '列表',
        bulletList: { label: '无序列表', icon: icon.bullet },
        orderedList: { label: '有序列表', icon: icon.ordered },
        taskList: { label: '任务列表', icon: icon.task },
      },
      advancedGroup: {
        label: '插入',
        image: null,
        codeBlock: { label: '代码块', icon: icon.code },
        table: null,
        math: null,
      },
      buildMenu: (builder) => {
        const advanced = builder.getGroup('advanced')
        advanced.addItem('images', {
          label: '图片',
          icon: icon.image,
          onRun: (ctx) => {
            const commands = ctx.get(commandsCtx)
            commands.call(clearTextInCurrentBlockCommand.key)
            void (async () => {
              const files = await pickImages()
              if (!files.length) return
              const imageBlock = imageBlockSchema.type(ctx)
              const view = ctx.get(editorViewCtx)
              try {
                const nodes = []
                for (const file of files) {
                  const src = await upload(file)
                  const node = imageBlock.createAndFill({ src })
                  if (node) nodes.push(node)
                }
                if (!nodes.length) return
                const frag = Fragment.fromArray(nodes)
                view.dispatch(view.state.tr.replaceSelection(new Slice(frag, 0, 0)))
              } catch {
                // surfaced via toast in upload wrapper
              }
              view.focus()
            })()
          },
        })
        advanced.addItem('tableSize', {
          label: '表格',
          icon: icon.table,
          onRun: (ctx) => {
            const commands = ctx.get(commandsCtx)
            const view = ctx.get(editorViewCtx)
            commands.call(clearTextInCurrentBlockCommand.key)
            const from = view.state.selection.from
            void (async () => {
              const size = await pickTableSize()
              if (!size) {
                view.focus()
                return
              }
              commands.call(addBlockTypeCommand.key, {
                nodeType: createTable(ctx, size.rows, size.cols),
              })
              commands.call(selectTextNearPosCommand.key, { pos: from })
              view.focus()
            })()
          },
        })
      },
    },
    [Crepe.Feature.ImageBlock]: {
      onUpload: upload,
      blockOnUpload: upload,
      inlineOnUpload: upload,
      blockUploadButton: '选择图片',
      blockUploadPlaceholderText: '或粘贴图片链接',
      blockCaptionPlaceholderText: '添加说明…',
      captionIcon: '',
      inlineUploadButton: '上传',
      inlineUploadPlaceholderText: '或粘贴链接',
    },
    [Crepe.Feature.Toolbar]: {
      boldLabel: '粗体',
      italicLabel: '斜体',
      strikethroughLabel: '删除线',
      codeLabel: '行内代码',
      linkLabel: '链接',
      latexLabel: '公式',
    },
    [Crepe.Feature.CodeMirror]: {
      searchPlaceholder: '搜索语言',
      copyText: '复制',
      noResultText: '无结果',
    },
    [Crepe.Feature.LinkTooltip]: {
      inputPlaceholder: '粘贴或输入链接…',
    },
  }
}

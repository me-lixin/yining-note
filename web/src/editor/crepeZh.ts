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
 * 见图知意：小尺寸下用清晰几何/字标，避免复杂字型 path 糊成「HK」之类。
 * 只用 fill（stroke 会被菜单 CSS 填成实心块）。
 */
function labelIcon(text: string, size = 11): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><text x="12" y="16.5" text-anchor="middle" font-size="${size}" font-weight="700" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" fill="currentColor">${text}</text></svg>`
}

const icon = {
  text: labelIcon('正'),
  h1: labelIcon('H1', 12),
  h2: labelIcon('H2', 12),
  h3: labelIcon('H3', 12),
  quote: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M7 8.5C7 6.6 8.6 5 10.5 5h.3v2.2h-.3c-1 0-1.7.8-1.7 1.7V11H12v8H5v-5.5C5 10.4 5.9 8.5 7 8.5zm9 0C16 6.6 17.6 5 19.5 5h.3v2.2h-.3c-1 0-1.7.8-1.7 1.7V11H21v8h-7v-5.5c0-3.1.9-5 2-5z"/></svg>`,
  divider: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="11" width="18" height="2" rx="1"/></svg>`,
  bullet: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="7" r="1.6"/><circle cx="6" cy="12" r="1.6"/><circle cx="6" cy="17" r="1.6"/><rect x="10" y="6.1" width="11" height="1.8" rx="0.9"/><rect x="10" y="11.1" width="11" height="1.8" rx="0.9"/><rect x="10" y="16.1" width="11" height="1.8" rx="0.9"/></svg>`,
  ordered: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M5.2 5.2h1.6V9H5.2V5.2zm-.6 5.6h2.8v1.5H6.2l1.3 2v.2H5v-1.4h1.2L5 11.1v-.3zm1 5h1.4V19H5.6v-3.2z"/><rect x="11" y="5.6" width="10" height="1.8" rx="0.9"/><rect x="11" y="11.1" width="10" height="1.8" rx="0.9"/><rect x="11" y="16.6" width="10" height="1.8" rx="0.9"/></svg>`,
  task: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M4 4h7v7H4V4zm1.6 1.6v3.8h3.8V5.6H5.6zm1 2 1 1 2.1-2.1.9.9-3 3-1.9-1.9.9-.9zM13.5 6.2H21v1.8h-7.5V6.2zM4 13h7v7H4v-7zm1.6 1.6v3.8h3.8v-3.8H5.6zM13.5 15.6H21v1.8h-7.5v-1.8z"/></svg>`,
  image: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5zm2 0v14h14V5H5z"/><circle cx="9" cy="9" r="1.7"/><path d="M5 17.2 9.1 12l2.9 2.9 3.2-3.7L19 17.2H5z"/></svg>`,
  code: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8.2 6.5 2.8 12l5.4 5.5 1.5-1.5L5.8 12l3.9-4zM15.8 6.5l-1.5 1.5L18.2 12l-3.9 4 1.5 1.5L21.2 12z"/></svg>`,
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
      strikethroughIcon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><text x="12" y="17" text-anchor="middle" font-size="14" font-weight="700" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" fill="currentColor">S</text><rect x="4" y="11" width="16" height="2" rx="1" fill="currentColor"/></svg>`,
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

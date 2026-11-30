import { commandsCtx, editorViewCtx } from '@milkdown/kit/core'
import type { Ctx } from '@milkdown/kit/ctx'
import { imageBlockSchema } from '@milkdown/kit/component/image-block'
import { toggleLinkCommand } from '@milkdown/kit/component/link-tooltip'
import {
  addBlockTypeCommand,
  blockquoteSchema,
  bulletListSchema,
  clearTextInCurrentBlockCommand,
  codeBlockSchema,
  emphasisSchema,
  headingSchema,
  hrSchema,
  inlineCodeSchema,
  isMarkSelectedCommand,
  linkSchema,
  listItemSchema,
  orderedListSchema,
  paragraphSchema,
  selectTextNearPosCommand,
  setBlockTypeCommand,
  strongSchema,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleStrongCommand,
  wrapInBlockTypeCommand,
} from '@milkdown/kit/preset/commonmark'
import {
  createTable,
  strikethroughSchema,
  toggleStrikethroughCommand,
} from '@milkdown/kit/preset/gfm'
import { undoCommand, redoCommand } from '@milkdown/kit/plugin/history'
import { Fragment, Slice, type MarkType } from '@milkdown/kit/prose/model'
import { TextSelection } from '@milkdown/kit/prose/state'
import { pickTableSize } from './tableSizePicker'
import type { MilkdownUpload } from './crepeZh'

export type EditorActionId =
  | 'undo'
  | 'redo'
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'quote'
  | 'hr'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'inlineCode'
  | 'link'
  | 'codeBlock'
  | 'image'
  | 'table'
  | 'selectParagraph'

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

function isMarkActive(ctx: Ctx, markType: MarkType): boolean {
  const commands = ctx.get(commandsCtx)
  if (commands.call(isMarkSelectedCommand.key, markType)) return true
  const view = ctx.get(editorViewCtx)
  const { state } = view
  if (state.storedMarks?.some((m) => m.type === markType)) return true
  if (state.selection instanceof TextSelection) {
    const cursor = state.selection.$cursor
    if (cursor?.marks().some((m) => m.type === markType)) return true
  }
  return false
}

export function selectCurrentParagraph(ctx: Ctx): void {
  const view = ctx.get(editorViewCtx)
  const { state } = view
  const $from = state.selection.$from
  let depth = $from.depth
  while (depth > 0 && !$from.node(depth).isTextblock) depth -= 1
  const node = $from.node(depth)
  if (!node.isTextblock) return
  const start = $from.start(depth)
  const end = start + node.content.size
  view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, start, end)))
  view.focus()
}

export function isActionActive(ctx: Ctx, id: EditorActionId): boolean {
  switch (id) {
    case 'bold':
      return isMarkActive(ctx, strongSchema.type(ctx))
    case 'italic':
      return isMarkActive(ctx, emphasisSchema.type(ctx))
    case 'strike':
      return isMarkActive(ctx, strikethroughSchema.type(ctx))
    case 'inlineCode':
      return isMarkActive(ctx, inlineCodeSchema.type(ctx))
    case 'link':
      return isMarkActive(ctx, linkSchema.type(ctx))
    default:
      return false
  }
}

export async function runEditorAction(
  ctx: Ctx,
  id: EditorActionId,
  upload?: MilkdownUpload,
): Promise<void> {
  const commands = ctx.get(commandsCtx)
  const view = ctx.get(editorViewCtx)

  switch (id) {
    case 'undo':
      commands.call(undoCommand.key)
      break
    case 'redo':
      commands.call(redoCommand.key)
      break
    case 'paragraph':
      commands.call(setBlockTypeCommand.key, { nodeType: paragraphSchema.type(ctx) })
      break
    case 'h1':
      commands.call(setBlockTypeCommand.key, {
        nodeType: headingSchema.type(ctx),
        attrs: { level: 1 },
      })
      break
    case 'h2':
      commands.call(setBlockTypeCommand.key, {
        nodeType: headingSchema.type(ctx),
        attrs: { level: 2 },
      })
      break
    case 'h3':
      commands.call(setBlockTypeCommand.key, {
        nodeType: headingSchema.type(ctx),
        attrs: { level: 3 },
      })
      break
    case 'quote':
      commands.call(wrapInBlockTypeCommand.key, { nodeType: blockquoteSchema.type(ctx) })
      break
    case 'hr':
      commands.call(clearTextInCurrentBlockCommand.key)
      commands.call(addBlockTypeCommand.key, { nodeType: hrSchema.type(ctx) })
      break
    case 'bullet':
      commands.call(wrapInBlockTypeCommand.key, { nodeType: bulletListSchema.type(ctx) })
      break
    case 'ordered':
      commands.call(wrapInBlockTypeCommand.key, { nodeType: orderedListSchema.type(ctx) })
      break
    case 'task':
      commands.call(wrapInBlockTypeCommand.key, {
        nodeType: listItemSchema.type(ctx),
        attrs: { checked: false },
      })
      break
    case 'bold':
      commands.call(toggleStrongCommand.key)
      break
    case 'italic':
      commands.call(toggleEmphasisCommand.key)
      break
    case 'strike':
      commands.call(toggleStrikethroughCommand.key)
      break
    case 'inlineCode':
      commands.call(toggleInlineCodeCommand.key)
      break
    case 'link':
      commands.call(toggleLinkCommand.key)
      break
    case 'codeBlock':
      commands.call(clearTextInCurrentBlockCommand.key)
      commands.call(addBlockTypeCommand.key, { nodeType: codeBlockSchema.type(ctx) })
      break
    case 'selectParagraph':
      selectCurrentParagraph(ctx)
      return
    case 'image': {
      if (!upload) break
      commands.call(clearTextInCurrentBlockCommand.key)
      const files = await pickImages()
      if (!files.length) {
        view.focus()
        return
      }
      const imageBlock = imageBlockSchema.type(ctx)
      try {
        const nodes = []
        for (const file of files) {
          const src = await upload(file)
          const node = imageBlock.createAndFill({ src })
          if (node) nodes.push(node)
        }
        if (!nodes.length) return
        view.dispatch(view.state.tr.replaceSelection(new Slice(Fragment.fromArray(nodes), 0, 0)))
      } catch {
        // toast handled by upload wrapper
      }
      break
    }
    case 'table': {
      commands.call(clearTextInCurrentBlockCommand.key)
      const from = view.state.selection.from
      const size = await pickTableSize()
      if (!size) {
        view.focus()
        return
      }
      commands.call(addBlockTypeCommand.key, {
        nodeType: createTable(ctx, size.rows, size.cols),
      })
      commands.call(selectTextNearPosCommand.key, { pos: from })
      break
    }
  }
  view.focus()
}

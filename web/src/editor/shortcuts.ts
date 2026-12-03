import { editorViewCtx } from '@milkdown/kit/core'
import type { Ctx } from '@milkdown/kit/ctx'
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@milkdown/kit/prose/state'
import { $prose } from '@milkdown/kit/utils'
import { inlineCodeKeymap } from '@milkdown/kit/preset/commonmark'
import { selectCurrentParagraph, runEditorAction, type EditorActionId } from './editorActions'
import type { MilkdownUpload } from './crepeZh'

/** Display label for Mod key on this platform. */
export function modKeyLabel(): string {
  return /Mac|iPhone|iPad/.test(navigator.platform) ||
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (navigator as any).userAgentData?.platform === 'macOS'
    ? '⌘'
    : 'Ctrl'
}

export type ShortcutRow = {
  action?: EditorActionId
  label: string
  keys: string
}

/** Cheatsheet rows. `keys` use Mod placeholder replaced at render time. */
export const SHORTCUT_ROWS: ShortcutRow[] = [
  { action: 'selectParagraph', label: '选中整段', keys: 'Mod+E' },
  { action: 'bold', label: '粗体', keys: 'Mod+B' },
  { action: 'italic', label: '斜体', keys: 'Mod+I' },
  { action: 'strike', label: '删除线', keys: 'Mod+Alt+X' },
  { action: 'inlineCode', label: '行内代码', keys: 'Mod+Shift+E' },
  { action: 'link', label: '链接', keys: 'Mod+Shift+K' },
  { action: 'paragraph', label: '正文', keys: 'Mod+Alt+0' },
  { action: 'h1', label: '一级标题', keys: 'Mod+Alt+1' },
  { action: 'h2', label: '二级标题', keys: 'Mod+Alt+2' },
  { action: 'h3', label: '三级标题', keys: 'Mod+Alt+3' },
  { action: 'quote', label: '引用', keys: 'Mod+Shift+B' },
  { action: 'bullet', label: '无序列表', keys: 'Mod+Alt+8' },
  { action: 'ordered', label: '有序列表', keys: 'Mod+Alt+7' },
  { action: 'task', label: '任务列表', keys: 'Mod+Shift+9' },
  { action: 'codeBlock', label: '代码块', keys: 'Mod+Alt+C' },
  { action: 'hr', label: '分割线', keys: 'Mod+Shift+H' },
  { action: 'image', label: '图片', keys: 'Mod+Shift+I' },
  { action: 'table', label: '表格', keys: 'Mod+Shift+T' },
  { action: 'undo', label: '撤销', keys: 'Mod+Z' },
  { action: 'redo', label: '重做', keys: 'Mod+Shift+Z' },
]

export function formatShortcutKeys(keys: string): string {
  const mod = modKeyLabel()
  return keys
    .replace(/Mod/g, mod)
    .replace(/\+/g, ' + ')
}

/** Remap inline code off Mod-E so we can use Mod-E for select-paragraph. */
export function remappedInlineCodeKeymap() {
  return (ctx: Ctx) => {
    ctx.update(inlineCodeKeymap.key, (prev) => ({
      ...prev,
      ToggleInlineCode: {
        ...prev.ToggleInlineCode,
        shortcuts: 'Mod-Shift-e',
      },
    }))
  }
}

function matchChord(e: KeyboardEvent, chord: string): boolean {
  const parts = chord.toLowerCase().split('-')
  const key = parts[parts.length - 1]!
  const needMod = parts.includes('mod')
  const needAlt = parts.includes('alt')
  const needShift = parts.includes('shift')
  const mod = e.metaKey || e.ctrlKey
  if (needMod !== mod) return false
  if (needAlt !== e.altKey) return false
  if (needShift !== e.shiftKey) return false
  return e.key.toLowerCase() === key || e.code.toLowerCase() === `key${key}`
}

const EXTRA: Array<{ chord: string; action: EditorActionId }> = [
  { chord: 'Mod-e', action: 'selectParagraph' },
  { chord: 'Mod-Shift-k', action: 'link' },
  { chord: 'Mod-Shift-9', action: 'task' },
  { chord: 'Mod-Shift-h', action: 'hr' },
  { chord: 'Mod-Shift-i', action: 'image' },
  { chord: 'Mod-Shift-t', action: 'table' },
]

/**
 * Extra app shortcuts (select paragraph, link, insert helpers).
 * Built-ins (bold/italic/headings/…) stay on Milkdown defaults.
 */
export function createAppShortcutPlugin(getUpload: () => MilkdownUpload | undefined) {
  return $prose((ctx) => {
    return new Plugin({
      key: new PluginKey('yn-app-shortcuts'),
      props: {
        handleKeyDown(view, event) {
          if (!(event instanceof KeyboardEvent)) return false
          if (view.composing) return false
          for (const { chord, action } of EXTRA) {
            if (!matchChord(event, chord)) continue
            event.preventDefault()
            if (action === 'selectParagraph') {
              selectCurrentParagraph(ctx)
              return true
            }
            void runEditorAction(ctx, action, getUpload())
            return true
          }
          return false
        },
      },
    })
  })
}

/**
 * Backspace at the start of an empty leading block deletes that block
 * (so an empty first line above an image/list does not get stuck).
 */
export function deleteEmptyLeadingBlock(
  state: EditorState,
  dispatch?: (tr: Transaction) => void,
): boolean {
  const { selection, doc } = state
  if (!selection.empty) return false
  if (doc.childCount < 2) return false

  const first = doc.child(0)
  if (!first.isTextblock) return false
  if (first.textContent.trim().length > 0) return false

  const $from = selection.$from
  if ($from.index(0) !== 0) return false
  // Only when caret is at the very start of that leading textblock.
  if ($from.parent !== first || $from.parentOffset !== 0) return false

  if (dispatch) {
    const tr = state.tr.delete(0, first.nodeSize)
    const sel = TextSelection.near(tr.doc.resolve(Math.min(1, tr.doc.content.size)), 1)
    tr.setSelection(sel)
    dispatch(tr.scrollIntoView())
  }
  return true
}

export function createLeadingEmptyBackspacePlugin() {
  return $prose(() => {
    return new Plugin({
      key: new PluginKey('yn-leading-empty-backspace'),
      props: {
        handleKeyDown(view, event) {
          if (!(event instanceof KeyboardEvent)) return false
          if (event.key !== 'Backspace') return false
          if (event.metaKey || event.ctrlKey || event.altKey) return false
          if (view.composing) return false
          return deleteEmptyLeadingBlock(view.state, view.dispatch.bind(view))
        },
      },
    })
  })
}

export function focusEditorView(ctx: Ctx): void {
  ctx.get(editorViewCtx).focus()
}

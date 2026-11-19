import type { CreateEditor } from './adapter'

/** 纯文本框。不是候选方案，只用来给输入延迟和体积提供基线。 */
export const createEditor: CreateEditor = async ({ root }) => {
  const textarea = document.createElement('textarea')
  textarea.className = 'plain-editor'
  root.append(textarea)
  const listeners: Array<() => void> = []
  textarea.addEventListener('input', () => listeners.forEach((fn) => fn()))

  return {
    setMarkdown(markdown) {
      textarea.value = markdown
    },
    getMarkdown: () => textarea.value,
    onUserEdit(callback) {
      listeners.push(callback)
    },
    setReadonly(value) {
      textarea.readOnly = value
    },
    destroy() {
      textarea.remove()
    },
  }
}

/** 两个候选编辑器对外的统一接口，对应设计文档第 5 节对编辑器组件的要求。 */
export interface EditorAdapter {
  /** 载入内容。不算用户编辑，不触发 onUserEdit。 */
  setMarkdown(markdown: string): void
  getMarkdown(): string
  /** 只有用户操作引起文档变化时才回调。 */
  onUserEdit(callback: () => void): void
  setReadonly(value: boolean): void
  destroy(): void
}

export interface EditorOptions {
  root: HTMLElement
  /** 上传一张图片，返回可访问的地址；失败时 reject。 */
  upload: (file: File) => Promise<string>
}

export type CreateEditor = (options: EditorOptions) => Promise<EditorAdapter>

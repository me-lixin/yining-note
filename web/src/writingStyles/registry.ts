export type WritingStyleId = string

export interface WritingStyle {
  id: WritingStyleId
  label: string
}

const styles = new Map<WritingStyleId, WritingStyle>()

export function registerWritingStyle(style: WritingStyle): void {
  styles.set(style.id, style)
}

export function listWritingStyles(): WritingStyle[] {
  return [...styles.values()]
}

export function getWritingStyle(id: WritingStyleId): WritingStyle | undefined {
  return styles.get(id)
}

registerWritingStyle({ id: 'default', label: '肄宁默认' })
registerWritingStyle({ id: 'github', label: 'GitHub' })

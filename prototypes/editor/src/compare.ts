import type { Nodes } from 'mdast'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'

export interface Difference {
  /** 差异所在的位置，例如 root > list[2] > listItem[0] */
  path: string
  expected: string
  actual: string
}

export interface CompareResult {
  equal: boolean
  /** 最多列出前 5 处 */
  differences: Difference[]
}

type Plain = { type: string; children?: Plain[]; [key: string]: unknown }

const parser = unified().use(remarkParse).use(remarkGfm)
const MAX_DIFFERENCES = 5
// position 是源码位置；spread 只表示列表项之间有没有空行。两者都不算内容差异。
const IGNORED_KEYS = new Set(['position', 'spread'])
// 摘录从第一处不同之前 40 个字符开始，最多 160 个字符
const EXCERPT_BEFORE = 40
const EXCERPT_LENGTH = 160
const MISSING = '（不存在）'

function simplify(node: Nodes): Plain {
  const plain: Plain = { type: node.type }
  for (const [key, value] of Object.entries(node)) {
    if (IGNORED_KEYS.has(key) || key === 'type' || key === 'children') continue
    if (value !== null && value !== undefined) plain[key] = value
  }
  if ('children' in node) plain.children = (node.children as Nodes[]).map(simplify)
  return plain
}

const show = (value: unknown): string => (value === undefined ? MISSING : JSON.stringify(value))

/** 两边都从第一处不同的字符附近截一段，长文本里靠后的改动也能在摘录里看出来。 */
function excerpts(a: string, b: string): [string, string] {
  let at = 0
  while (at < a.length && a[at] === b[at]) at++
  const start = Math.max(0, at - EXCERPT_BEFORE)
  const end = start + EXCERPT_LENGTH
  const cut = (text: string) => `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
  return [cut(a), cut(b)]
}

function textOf(node: Plain): string {
  if (typeof node.value === 'string') return node.value
  return node.children?.map(textOf).join('') ?? ''
}

function firstDifferentField(a: Plain, b: Plain): string | undefined {
  const { children: _a, ...ownA } = a
  const { children: _b, ...ownB } = b
  const keys = new Set([...Object.keys(ownA), ...Object.keys(ownB)])
  for (const key of keys) {
    if (JSON.stringify(ownA[key]) !== JSON.stringify(ownB[key])) return key
  }
  return undefined
}

function walk(expected: Plain, actual: Plain, path: string, out: Difference[]): void {
  if (out.length >= MAX_DIFFERENCES) return
  const field = firstDifferentField(expected, actual)
  if (field !== undefined) {
    const [a, b] = excerpts(show(expected[field]), show(actual[field]))
    out.push({ path, expected: `${field}: ${a}`, actual: `${field}: ${b}` })
    return
  }
  const a = expected.children ?? []
  const b = actual.children ?? []
  if (a.length !== b.length) {
    let index = 0
    while (index < a.length && JSON.stringify(a[index]) === JSON.stringify(b[index])) index++
    const childA = a[index]
    const childB = b[index]
    const [textA, textB] = excerpts(show(childA && textOf(childA)), show(childB && textOf(childB)))
    const side = (count: number, child: Plain | undefined, text: string) =>
      `子节点 ${count} 个，从 [${index}] 起不同：${child ? `${child.type} ` : ''}${text}`
    out.push({ path, expected: side(a.length, childA, textA), actual: side(b.length, childB, textB) })
    return
  }
  a.forEach((child, index) => {
    walk(child, b[index]!, `${path} > ${child.type}[${index}]`, out)
  })
}

// 换行符先统一成 \n：CRLF 和 LF 的区别不算内容差异
const parse = (markdown: string): Plain => simplify(parser.parse(markdown.replace(/\r\n?/g, '\n')))

/** 比较两段 Markdown 的内容是否一致。空白、列表符号、分割线写法、表格对齐空格等等价写法不算差异。 */
export function compareMarkdown(expected: string, actual: string): CompareResult {
  const differences: Difference[] = []
  walk(parse(expected), parse(actual), 'root', differences)
  return { equal: differences.length === 0, differences }
}

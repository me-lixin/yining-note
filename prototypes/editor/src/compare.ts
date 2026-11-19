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

function simplify(node: Nodes): Plain {
  const plain: Plain = { type: node.type }
  for (const [key, value] of Object.entries(node)) {
    if (IGNORED_KEYS.has(key) || key === 'type' || key === 'children') continue
    if (value !== null && value !== undefined) plain[key] = value
  }
  if ('children' in node) plain.children = (node.children as Nodes[]).map(simplify)
  return plain
}

function describe(node: Plain | undefined): string {
  if (!node) return '（不存在）'
  const { children, ...own } = node
  const text = JSON.stringify(children ? { ...own, children: children.map((child) => child.type) } : own)
  return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

function ownFieldsEqual(a: Plain, b: Plain): boolean {
  const { children: _a, ...ownA } = a
  const { children: _b, ...ownB } = b
  const keys = new Set([...Object.keys(ownA), ...Object.keys(ownB)])
  for (const key of keys) {
    if (JSON.stringify(ownA[key]) !== JSON.stringify(ownB[key])) return false
  }
  return true
}

function walk(expected: Plain, actual: Plain, path: string, out: Difference[]): void {
  if (out.length >= MAX_DIFFERENCES) return
  const sameShape = (expected.children?.length ?? -1) === (actual.children?.length ?? -1)
  if (!ownFieldsEqual(expected, actual) || !sameShape) {
    out.push({ path, expected: describe(expected), actual: describe(actual) })
    return
  }
  expected.children?.forEach((child, index) => {
    walk(child, actual.children![index]!, `${path} > ${child.type}[${index}]`, out)
  })
}

/** 比较两段 Markdown 的内容是否一致。空白、列表符号、分割线写法、表格对齐空格等等价写法不算差异。 */
export function compareMarkdown(expected: string, actual: string): CompareResult {
  const differences: Difference[] = []
  walk(simplify(parser.parse(expected)), simplify(parser.parse(actual)), 'root', differences)
  return { equal: differences.length === 0, differences }
}

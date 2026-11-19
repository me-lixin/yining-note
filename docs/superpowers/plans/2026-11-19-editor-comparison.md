# 编辑器对比原型（阶段 0）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `prototypes/editor/` 下为 Milkdown 和 Tiptap 各搭一个最小页面，按设计文档 4.3 的七条标准对比，选定编辑器内核并把结论写回设计文档。

**Architecture:** 一个不带框架的 Vite + TypeScript 小工程。两个候选编辑器各写一个适配器，实现同一个接口（载入 Markdown、取出 Markdown、用户编辑通知、只读开关）；一个公共的测试页面负责样本切换、往返比较、模拟上传和输入延迟采样；一个脚本用本机 Chrome 自动跑完能自动化的检查并输出报告。手机输入和手感由作者手动完成。

**Tech Stack:** Vite 8、TypeScript 7、Vitest 5、`@milkdown/crepe` 7.23、Tiptap 3.34（`@tiptap/markdown`）、unified + remark（往返比较）、playwright-core（驱动本机 Chrome，不下载浏览器）、uv + PyMySQL（导出旧笔记）。

对应设计文档：`docs/superpowers/specs/2026-11-19-yining-note-design.md` 的 4.3 节和第 10 节阶段 0。

## Global Constraints

- 存储格式固定为 Markdown。
- 原型代码放在 `prototypes/editor/`，是一次性的，不进入正式工程（`web/`、`server/`）。
- 七条标准中第 1 至 5 条是硬性条件：往返无损、长文性能、代码块、图片粘贴、手机输入。都满足时由第 6 条（手感）决定；第 7 条（体积）只作参考。默认首选 Milkdown。
- 往返无损的含义：加载一篇笔记后不做任何编辑直接序列化，结果与原文的差异只允许是空白和等价写法。
- 是否需要保存，由编辑器是否发生过用户编辑来判断，不通过比较字符串判断。载入内容不算用户编辑。
- 长文指三万字文档。
- 作者的真实笔记只放在 `prototypes/editor/samples/real/`，该目录不进入版本库。数据库账号密码只通过环境变量传入，不写进任何文件。
- 依赖版本固定为本计划 `package.json` 中的精确版本，不要升级或替换。
- 提交信息沿用仓库现有写法：`feat: 中文说明`、`docs: 中文说明`。

## 写计划时已经验证过的事实

下面的代码在写计划时已经在临时目录里完整跑通过一遍（类型检查、12 个单元测试、`pnpm check` 全流程），执行时照抄即可。跑通时观察到的情况记录在这里，执行时看到同样的现象属于预期：

- **安装源**：这台机器访问 `registry.npmjs.org` 只有约 10 至 20 KB/s，完整安装要一分半以上，个别请求会卡住。安装命令统一带 `--registry=https://registry.npmmirror.com`，两秒左右装完。不新增 `.npmrc`。
- **Milkdown 的 ImageBlock 功能往返有损**：它把图片的替代文字用来存缩放比例，`![截图](a.png)` 取回来变成 `![1.00](a.png)`。适配器里已经关掉这个功能，关掉后图片替代文字保持不变。
- **Milkdown 默认把 `-` 列表写成 `*`、把 `---` 写成 `***`**：适配器里已经通过序列化选项改回 `-`。
- **Tiptap 会改写正文里的尖括号**：`尖括号 <T>` 取回来是 `尖括号 &lt;T&gt;`，独立成行的 `<div>…</div>` 会丢掉标签只留文字。所以任务 4 结束时 Tiptap 的“往返无损”显示不通过，这是对比要记录的发现，不是适配器写错了，不要为了让它通过去改样本或比较函数。
- **输入延迟的测量下限约为 30 ms**：测的是按键到下一帧画完的时间，连纯文本框的 p95 也在 25 至 33 ms。所以通过线定为 p95 不超过 50 ms，并且要和纯文本基线对照着看。
- **语法样本上的参考数据**（本机，生产构建）：首屏 gzip 体积 纯文本 38 KB、Milkdown 473 KB、Tiptap 246 KB；三万字长文输入延迟 p95 分别为 30、27、27 ms；长文载入 Milkdown 约 270 ms、Tiptap 约 120 ms。

## 文件结构

```
prototypes/editor/
  package.json            依赖和脚本
  tsconfig.json
  vite.config.ts          多页面构建 + 模拟上传接口
  index.html              三个页面的入口链接
  plain.html              纯文本框基线页面
  milkdown.html
  tiptap.html
  src/
    compare.ts            往返比较：两段 Markdown 的内容是否一致
    compare.test.ts
    adapter.ts            两个候选共同实现的接口
    plain.ts              纯文本框适配器（基线，不是候选）
    milkdown.ts           Milkdown 适配器
    tiptap.ts             Tiptap 适配器
    tiptap.css            Tiptap 的基础样式（它本身不带样式）
    harness.ts            公共测试页面 + 给脚本用的 window.__proto
    harness.css
    entry-plain.ts        三个页面各自的入口，只做一件事：把适配器交给 harness
    entry-milkdown.ts
    entry-tiptap.ts
  samples/
    syntax.md             覆盖全部语法的样本（进版本库）
    real/                 作者的真实笔记（不进版本库）
  scripts/
    check.mjs             自动检查并输出报告
    export_legacy.py      从旧库导出真实笔记
  .uploads/ dist/ report/ 运行时产生，不进版本库
```

所有命令除特别说明外都在 `/Users/lixin/project/yining-note/prototypes/editor` 下执行。

---

### Task 1: 工程骨架与往返比较函数

**Files:**
- Create: `prototypes/editor/package.json`
- Create: `prototypes/editor/tsconfig.json`
- Create: `prototypes/editor/src/compare.ts`
- Test: `prototypes/editor/src/compare.test.ts`
- Modify: `.gitignore`（仓库根目录）

> **执行记录（2026-11-19）**：任务复查后对 `src/compare.ts` 做了两处修正（提交 `ed02b8e`），下面 Step 5 和 Step 7 的代码是修正前的版本，以仓库里的文件为准。修正内容：比较前把 CRLF 和单独的 CR 统一成 LF；差异说明改为指出不同的字段或第一个不同的子节点，并在不同之处附近截取摘录。测试由 12 个增加到 15 个。因此后面各任务示例输出里“原文 / 取回”两行的具体文字会和实际不同，差异的位置（`root > …`）不变。

**Interfaces:**
- Consumes: 无
- Produces:
  - `compareMarkdown(expected: string, actual: string): CompareResult`
  - `interface CompareResult { equal: boolean; differences: Difference[] }`（`differences` 最多 5 项）
  - `interface Difference { path: string; expected: string; actual: string }`

- [ ] **Step 1: 创建 `package.json`**

```json
{
  "name": "yining-note-editor-prototype",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "check": "node scripts/check.mjs"
  },
  "dependencies": {
    "@milkdown/crepe": "7.23.0",
    "@milkdown/kit": "7.23.0",
    "@tiptap/core": "3.34.0",
    "@tiptap/extension-code-block-lowlight": "3.34.0",
    "@tiptap/extension-image": "3.34.0",
    "@tiptap/extension-list": "3.34.0",
    "@tiptap/extension-table": "3.34.0",
    "@tiptap/markdown": "3.34.0",
    "@tiptap/pm": "3.34.0",
    "@tiptap/starter-kit": "3.34.0",
    "lowlight": "3.3.0",
    "remark-gfm": "4.0.1",
    "remark-parse": "11.0.0",
    "unified": "11.0.5"
  },
  "devDependencies": {
    "@types/mdast": "4.0.4",
    "@types/node": "26.6.6",
    "playwright-core": "1.65.1",
    "typescript": "7.0.2",
    "vite": "8.3.8",
    "vitest": "5.1.1"
  }
}
```

- [ ] **Step 2: 创建 `tsconfig.json`**

````json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client", "node"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src", "vite.config.ts"]
}
````

- [ ] **Step 3: 在仓库根目录的 `.gitignore` 末尾追加**

```
node_modules/
prototypes/editor/dist/
prototypes/editor/report/
prototypes/editor/.uploads/
prototypes/editor/samples/real/
```

- [ ] **Step 4: 安装依赖**

Run: `pnpm install --registry=https://registry.npmmirror.com`
Expected: 以 `Done in …` 结束，生成 `pnpm-lock.yaml` 和 `node_modules/`。

- [ ] **Step 5: 写失败的测试 `src/compare.test.ts`**

````ts
import { describe, expect, it } from 'vitest'
import { compareMarkdown } from './compare'

describe('compareMarkdown：等价写法不算差异', () => {
  it('完全相同的文本', () => {
    const md = '# 标题\n\n正文\n'
    expect(compareMarkdown(md, md)).toEqual({ equal: true, differences: [] })
  })

  it('列表符号、分割线、多余空行', () => {
    const a = '- 一\n- 二\n\n---\n\n结尾\n'
    const b = '* 一\n* 二\n\n\n***\n\n\n结尾'
    expect(compareMarkdown(a, b).equal).toBe(true)
  })

  it('表格的对齐空格和分隔线长度', () => {
    const a = '| 列一 | 列二 |\n| --- | --- |\n| a | b |\n'
    const b = '| 列一  | 列二  |\n| -- | -- |\n| a   | b   |\n'
    expect(compareMarkdown(a, b).equal).toBe(true)
  })

  it('列表项之间有没有空行', () => {
    expect(compareMarkdown('- 一\n- 二\n', '- 一\n\n- 二\n').equal).toBe(true)
  })

  it('多余的转义符', () => {
    expect(compareMarkdown('价格是 3\\*4\n', '价格是 3*4\n').equal).toBe(true)
  })
})

describe('compareMarkdown：内容变化要报出来', () => {
  it('图片的替代文字被改写', () => {
    const result = compareMarkdown('![截图](/files/a.png)\n', '![1.00](/files/a.png)\n')
    expect(result.equal).toBe(false)
    expect(result.differences).toHaveLength(1)
    expect(result.differences[0]!.path).toBe('root > paragraph[0] > image[0]')
    expect(result.differences[0]!.expected).toContain('截图')
    expect(result.differences[0]!.actual).toContain('1.00')
  })

  it('代码块的缩进被改动', () => {
    const a = '```java\nclass A {\n    int x;\n}\n```\n'
    const b = '```java\nclass A {\n  int x;\n}\n```\n'
    expect(compareMarkdown(a, b).equal).toBe(false)
  })

  it('代码块的语言丢失', () => {
    expect(compareMarkdown('```java\nint x;\n```\n', '```\nint x;\n```\n').equal).toBe(false)
  })

  it('任务列表的勾选状态丢失', () => {
    expect(compareMarkdown('- [x] 完成\n', '- [ ] 完成\n').equal).toBe(false)
  })

  it('段落内的换行被合并', () => {
    expect(compareMarkdown('第一行\n第二行\n', '第一行 第二行\n').equal).toBe(false)
  })

  it('少了一个段落', () => {
    const result = compareMarkdown('一\n\n二\n\n三\n', '一\n\n三\n')
    expect(result.equal).toBe(false)
    expect(result.differences[0]!.path).toBe('root')
  })

  it('最多列出 5 处差异', () => {
    const a = Array.from({ length: 8 }, (_, i) => `段落 ${i}`).join('\n\n')
    const b = Array.from({ length: 8 }, (_, i) => `改动 ${i}`).join('\n\n')
    expect(compareMarkdown(a, b).differences).toHaveLength(5)
  })
})
````

- [ ] **Step 6: 运行测试，确认失败**

Run: `pnpm test`
Expected: FAIL，报错信息里有 `./compare`（找不到这个模块）。

- [ ] **Step 7: 实现 `src/compare.ts`**

做法：用 remark 把两段 Markdown 都解析成语法树，去掉源码位置和 `spread`（列表项之间有没有空行）后逐节点比较。这样空白、列表符号、分割线写法、表格对齐空格都不算差异，而文字、代码、图片地址和替代文字、勾选状态的变化都会被报出来。

````ts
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
````

- [ ] **Step 8: 运行测试和类型检查，确认通过**

Run: `pnpm test && pnpm typecheck`
Expected: `Tests  12 passed (12)`，类型检查无输出。

- [ ] **Step 9: 提交**

```bash
cd /Users/lixin/project/yining-note
git add .gitignore prototypes/editor/package.json prototypes/editor/pnpm-lock.yaml prototypes/editor/tsconfig.json prototypes/editor/src/compare.ts prototypes/editor/src/compare.test.ts
git commit -m "feat: 编辑器对比原型的工程骨架和往返比较函数"
```

---

### Task 2: 测试页面、模拟上传、纯文本基线和自动检查脚本

这一步先用纯文本框把整条检查流程跑通，后面两个任务只需要各加一个适配器。

**Files:**
- Create: `prototypes/editor/vite.config.ts`
- Create: `prototypes/editor/index.html`
- Create: `prototypes/editor/plain.html`
- Create: `prototypes/editor/src/adapter.ts`
- Create: `prototypes/editor/src/plain.ts`
- Create: `prototypes/editor/src/entry-plain.ts`
- Create: `prototypes/editor/src/harness.ts`
- Create: `prototypes/editor/src/harness.css`
- Create: `prototypes/editor/samples/syntax.md`
- Create: `prototypes/editor/scripts/check.mjs`

> **执行记录（2026-11-19）**：任务复查后对 `src/harness.ts` 和 `scripts/check.mjs` 做了三处修正（提交 `ff9483f`），下面的代码是修正前的版本，以仓库里的文件为准。
> 1. 载入前先把编辑计数清零，载入过程中同步触发的回调也会被计入。
> 2. 长文样本改为不计空白满三万字：语法样本 10 份，每份后面用正文段落补足（共 30030 字、40 个代码块）。`ProtoApi` 多了 `sampleSize(sample)`，长文那一行输出变成“输入延迟（长文，30030 字不计空白）：…”。
> 3. 输入的文字没有进入编辑器、或记录到的按键数不对时，脚本直接报错，不再输出延迟数字。
>
> 后面各任务示例输出里的长文延迟和载入耗时是按旧样本测的，实际数字会不同。

**Interfaces:**
- Consumes: `compareMarkdown`、`CompareResult`（Task 1）
- Produces:
  - `interface EditorAdapter { setMarkdown(markdown: string): void; getMarkdown(): string; onUserEdit(callback: () => void): void; setReadonly(value: boolean): void; destroy(): void }`
  - `interface EditorOptions { root: HTMLElement; upload: (file: File) => Promise<string> }`
  - `type CreateEditor = (options: EditorOptions) => Promise<EditorAdapter>`
  - `start(name: string, createEditor: CreateEditor): Promise<void>`（`src/harness.ts`）
  - 页面结构：编辑器挂在 `#editor` 下
  - `window.__proto: ProtoApi`，方法见 `src/harness.ts`
  - 模拟上传接口：`POST /api/files`，请求体是图片二进制，`Content-Type` 是图片类型，1.5 秒后返回 `{ "url": "/files/<32 位十六进制>.<扩展名>" }`；带 `?fail=1` 时返回 500
  - `pnpm check [plain|milkdown|tiptap …]`

- [ ] **Step 1: 创建 `src/adapter.ts`**

````ts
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
````

- [ ] **Step 2: 创建 `src/plain.ts`**

````ts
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
````

- [ ] **Step 3: 创建 `src/harness.ts`**

````ts
import type { CreateEditor } from './adapter'
import { compareMarkdown, type CompareResult } from './compare'
import './harness.css'

export const LONG_SAMPLE = '（生成）长文'
const LONG_SAMPLE_CHARS = 30000

export interface RoundtripResult extends CompareResult {
  /** setMarkdown 耗时，毫秒 */
  loadMs: number
}

/** 给自动化脚本用的入口，挂在 window.__proto 上。 */
export interface ProtoApi {
  samples: string[]
  /** 载入一个样本，返回 setMarkdown 的耗时（毫秒）。 */
  load(sample: string): number
  loadText(markdown: string): number
  markdown(): string
  /** 载入样本后立即取回 Markdown，与原文比较。 */
  roundtrip(sample: string): RoundtripResult
  /** 最近一次载入之后，用户编辑回调被触发的次数。 */
  edits(): number
  setUploadMode(mode: 'ok' | 'fail'): void
  startLatency(): void
  /** 返回每次按键从 keydown 到下一帧画完的耗时（毫秒）。 */
  stopLatency(): number[]
}

declare global {
  interface Window {
    __proto: ProtoApi
  }
}

function collectSamples(): Map<string, string> {
  const files = import.meta.glob<string>('../samples/**/*.md', { query: '?raw', import: 'default', eager: true })
  const samples = new Map<string, string>()
  for (const [path, content] of Object.entries(files)) samples.set(path.replace('../samples/', ''), content)
  const syntax = samples.get('syntax.md')
  if (syntax) {
    const copies = Math.ceil(LONG_SAMPLE_CHARS / syntax.length)
    samples.set(LONG_SAMPLE, Array.from({ length: copies }, () => syntax).join('\n'))
  }
  return samples
}

export async function start(name: string, createEditor: CreateEditor): Promise<void> {
  const samples = collectSamples()
  document.body.innerHTML = `
    <header class="bar">
      <strong>${name}</strong>
      <label>样本 <select id="sample"></select></label>
      <button id="roundtrip">往返检查</button>
      <button id="showMarkdown">查看 Markdown</button>
      <label><input type="checkbox" id="readonly"> 只读</label>
      <label><input type="checkbox" id="failUpload"> 让上传失败</label>
      <span id="status"></span>
    </header>
    <pre id="report" hidden></pre>
    <main id="editor"></main>`
  const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const select = $<HTMLSelectElement>('#sample')
  const report = $('#report')
  for (const sample of samples.keys()) select.add(new Option(sample, sample))

  let uploadMode: 'ok' | 'fail' = 'ok'
  const upload = async (file: File): Promise<string> => {
    const response = await fetch(`/api/files${uploadMode === 'fail' ? '?fail=1' : ''}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    })
    if (!response.ok) throw new Error(`上传失败：HTTP ${response.status}`)
    return ((await response.json()) as { url: string }).url
  }

  const editor = await createEditor({ root: $('#editor'), upload })
  let edits = 0
  const renderStatus = () => {
    $('#status').textContent = edits ? `已修改（${edits} 次）` : '未修改'
  }
  editor.onUserEdit(() => {
    edits++
    renderStatus()
  })

  const loadText = (markdown: string): number => {
    const startedAt = performance.now()
    editor.setMarkdown(markdown)
    const loadMs = Math.round(performance.now() - startedAt)
    edits = 0
    renderStatus()
    return loadMs
  }
  const load = (sample: string): number => {
    const markdown = samples.get(sample)
    if (markdown === undefined) throw new Error(`没有这个样本：${sample}`)
    select.value = sample
    return loadText(markdown)
  }
  const roundtrip = (sample: string): RoundtripResult => {
    const loadMs = load(sample)
    return { ...compareMarkdown(samples.get(sample)!, editor.getMarkdown()), loadMs }
  }

  let latencies: number[] | null = null
  window.addEventListener(
    'keydown',
    () => {
      if (!latencies) return
      const sink = latencies
      const pressedAt = performance.now()
      requestAnimationFrame(() => requestAnimationFrame(() => sink.push(performance.now() - pressedAt)))
    },
    true,
  )

  select.addEventListener('change', () => {
    report.hidden = true
    load(select.value)
  })
  $('#roundtrip').addEventListener('click', () => {
    const result = roundtrip(select.value)
    const lines = result.equal
      ? ['内容一致。']
      : result.differences.flatMap((d) => [`位置：${d.path}`, `  原文：${d.expected}`, `  取回：${d.actual}`])
    report.textContent = [`载入耗时 ${result.loadMs} ms`, ...lines].join('\n')
    report.hidden = false
  })
  $('#showMarkdown').addEventListener('click', () => {
    report.textContent = editor.getMarkdown()
    report.hidden = false
  })
  $<HTMLInputElement>('#readonly').addEventListener('change', (event) => {
    editor.setReadonly((event.target as HTMLInputElement).checked)
  })
  $<HTMLInputElement>('#failUpload').addEventListener('change', (event) => {
    uploadMode = (event.target as HTMLInputElement).checked ? 'fail' : 'ok'
  })

  window.__proto = {
    samples: [...samples.keys()],
    load,
    loadText,
    markdown: () => editor.getMarkdown(),
    roundtrip,
    edits: () => edits,
    setUploadMode(mode) {
      uploadMode = mode
      $<HTMLInputElement>('#failUpload').checked = mode === 'fail'
    },
    startLatency() {
      latencies = []
    },
    stopLatency() {
      const result = latencies ?? []
      latencies = null
      return result
    },
  }

  if (samples.has('syntax.md')) load('syntax.md')
}
````

- [ ] **Step 4: 创建 `src/harness.css`**

````css
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: #fbfaf6;
}
.bar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding: 8px 16px;
  font-size: 13px;
  background: #f1eee6;
  border-bottom: 1px solid #ddd8cb;
}
.bar select { max-width: 220px; }
#status { margin-left: auto; color: #6b665c; }
#report {
  margin: 0;
  padding: 12px 16px;
  max-height: 40vh;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  background: #fffdf7;
  border-bottom: 1px solid #ddd8cb;
}
#editor {
  max-width: 760px;
  margin: 0 auto;
  padding: 32px 20px 40vh;
}
.plain-editor {
  width: 100%;
  height: 70vh;
  box-sizing: border-box;
  font: 15px/1.7 ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
}
/* Milkdown 上传中的本地预览 */
.upload-preview img { max-width: 100%; opacity: 0.6; border-radius: 6px; }
.upload-preview.is-failed img { outline: 2px solid #b4412f; }
.upload-preview.is-failed::after { content: '上传失败'; margin-left: 8px; font-size: 12px; color: #b4412f; }
````

- [ ] **Step 5: 创建 `src/entry-plain.ts`**

````ts
import { start } from './harness'
import { createEditor } from './plain'

void start('plain', createEditor)
````

- [ ] **Step 6: 创建 `plain.html`**

````html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>plain · 编辑器对比</title>
  </head>
  <body>
    <script type="module" src="/src/entry-plain.ts"></script>
  </body>
</html>
````

- [ ] **Step 7: 创建 `index.html`**

````html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>编辑器对比原型</title>
  </head>
  <body style="font-family: -apple-system, 'PingFang SC', sans-serif; padding: 24px; line-height: 2">
    <h1>编辑器对比原型</h1>
    <ul>
      <li><a href="/milkdown.html">Milkdown</a></li>
      <li><a href="/tiptap.html">Tiptap</a></li>
      <li><a href="/plain.html">纯文本框（基线，不是候选）</a></li>
    </ul>
  </body>
</html>
````

- [ ] **Step 8: 创建 `vite.config.ts`**

````ts
import { randomBytes } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { defineConfig, type Connect, type Plugin } from 'vite'

const UPLOAD_DIR = join(import.meta.dirname, '.uploads')
const UPLOAD_DELAY_MS = 1500
const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

/** 模拟图片上传，只给原型用：POST /api/files 延迟 1.5 秒后返回地址，带 ?fail=1 时返回 500。 */
function mockUpload(): Plugin {
  const install = (middlewares: Connect.Server) => {
    middlewares.use('/api/files', (req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        setTimeout(() => {
          res.setHeader('Content-Type', 'application/json')
          const extension = EXTENSIONS[req.headers['content-type'] ?? '']
          if (req.url?.includes('fail=1') || req.method !== 'POST' || !extension) {
            res.statusCode = req.url?.includes('fail=1') ? 500 : 400
            res.end(JSON.stringify({ code: 'upload_failed', message: '上传失败' }))
            return
          }
          mkdirSync(UPLOAD_DIR, { recursive: true })
          const name = `${randomBytes(16).toString('hex')}.${extension}`
          writeFileSync(join(UPLOAD_DIR, name), Buffer.concat(chunks))
          res.end(JSON.stringify({ url: `/files/${name}` }))
        }, UPLOAD_DELAY_MS)
      })
    })
    middlewares.use('/files', (req: IncomingMessage, res: ServerResponse) => {
      const name = (req.url ?? '').replace(/[^a-z0-9.]/g, '')
      const file = join(UPLOAD_DIR, name)
      if (!name || !existsSync(file)) {
        res.statusCode = 404
        res.end()
        return
      }
      createReadStream(file).pipe(res)
    })
  }
  return {
    name: 'mock-upload',
    configureServer: (server) => install(server.middlewares),
    configurePreviewServer: (server) => install(server.middlewares),
  }
}

export default defineConfig({
  plugins: [mockUpload()],
  // Milkdown 的界面组件基于 Vue，这三个开关不设置会在控制台告警
  define: {
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
  build: {
    rollupOptions: {
      input: ['index.html', 'plain.html', 'milkdown.html', 'tiptap.html'].filter((file) => existsSync(file)),
    },
  },
})
````

- [ ] **Step 9: 创建 `samples/syntax.md`**

这份样本同时是往返检查的基准和长文样本的原料（测试页面把它重复到三万字以上）。其中“特殊字符”那一段是故意放的，用来暴露编辑器对星号、下划线、反斜杠、尖括号的改写。

````markdown
# 语法样本

这份样本覆盖第一版支持的全部内容类型，用来检查编辑器载入后再取回的 Markdown 是否和原文一致。

## 行内格式

一段文字里有**粗体**、*斜体*、~~删除线~~、`行内代码`，还有一个[链接](https://example.com/docs?id=1)。

中英文混排 English words 与数字 12345，以及全角标点：“引号”、——破折号、……省略号。

特殊字符不应该被改写：3 * 4 = 12，a_b_c，路径 C:\Users\me，尖括号 <T>，以及 # 不是标题。

## 标题层级

### 三级标题

正文段落。

## 列表

- 无序列表第一项
- 无序列表第二项
  - 嵌套一层
    - 嵌套两层
- 无序列表第三项

1. 有序列表第一项
2. 有序列表第二项
   1. 嵌套有序
   2. 嵌套有序
3. 有序列表第三项

- [x] 已完成的任务
- [ ] 未完成的任务
  - [ ] 嵌套任务

## 引用

> 引用里的第一段。
>
> 引用里的第二段，带**粗体**。

## 代码

```java
public class RetryDemo {
    private static final int MAX = 3;

    public static void main(String[] args) {
        for (int i = 0; i < MAX; i++) {
            System.out.println("第 " + i + " 次重试");
        }
    }
}
```

```python
def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)
```

```
没有标注语言的代码块
    保留    多个空格
```

```makefile
build:
	go build -o bin/app ./cmd/app
```

## 表格

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `consumeTimeout` | 15 | 消费超时，单位分钟 |
| `maxReconsumeTimes` | 16 | 最大重试次数 |

## 图片

![消费耗时曲线](/files/2026/11/0123456789abcdef0123456789abcdef.png)

## 分割线

上面的内容。

---

下面的内容。
````

- [ ] **Step 10: 创建 `scripts/check.mjs`**

说明：
- 用生产构建加 `vite preview` 来测，不用开发服务器，这样体积和性能都是接近上线时的数字。
- 用 `playwright-core` 驱动本机已安装的 Chrome（`channel: 'chrome'`），不下载浏览器。
- 粘贴用合成的 `ClipboardEvent`，不碰系统剪贴板，不会覆盖作者正在用的剪贴板内容。
- 输入延迟：每次按键从 `keydown` 到之后第二个动画帧的耗时，取中位数和 p95。

````js
// 自动检查：构建页面，在本机 Chrome 里逐项测量，结果写到 report/report.json 并打印摘要。
// 用法：pnpm check            检查全部
//       pnpm check milkdown   只检查指定的编辑器（纯文本基线总会一起跑）
//       pnpm check plain      只跑纯文本基线
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const PORT = 5199
const BASE = `http://127.0.0.1:${PORT}`
const ALL_EDITORS = ['plain', 'milkdown', 'tiptap']
const requested = process.argv.slice(2)
const unknown = requested.filter((name) => !ALL_EDITORS.includes(name))
if (unknown.length) throw new Error(`不认识的编辑器：${unknown.join('、')}`)
// 纯文本基线总是要跑，体积和延迟都要和它比
const EDITORS = requested.length ? ALL_EDITORS.filter((name) => name === 'plain' || requested.includes(name)) : ALL_EDITORS
const LONG_SAMPLE = '（生成）长文'
const TYPED = 'the quick brown fox jumps over the lazy dog 0123456789 again'
const LATENCY_LIMIT_MS = 50
const UPLOAD_WAIT_MS = 2500
const LINE_START = process.platform === 'darwin' ? 'Meta+ArrowLeft' : 'Home'
const CODE = ['def walk(node):', '    for child in node.children:', '        if child.visible:', '\t\t\tyield child'].join('\n')
const CODE_AREA = '#editor .cm-content, #editor pre code'

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b)
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * p) / 100))] ?? 0)
}

/** 首屏需要下载的 JS 和 CSS（HTML 里直接引用的那些）gzip 后的总字节数。 */
function initialGzipBytes(name) {
  const html = readFileSync(`dist/${name}.html`, 'utf8')
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((match) => match[1])
  return [...new Set(assets)].reduce((sum, asset) => sum + gzipSync(readFileSync(`dist${asset}`)).length, 0)
}

async function measureLatency(page, name, sample) {
  const loadMs = await page.evaluate((s) => window.__proto.load(s), sample)
  if (name === 'plain') {
    await page.click('#editor textarea')
    await page.evaluate(() => {
      const textarea = document.querySelector('#editor textarea')
      const middle = Math.floor(textarea.value.length / 2)
      textarea.setSelectionRange(middle, middle)
    })
  } else {
    const paragraphs = page.locator('#editor .ProseMirror > p')
    await paragraphs.nth(Math.floor((await paragraphs.count()) / 2)).click()
  }
  await page.evaluate(() => window.__proto.startLatency())
  await page.keyboard.type(TYPED, { delay: 40 })
  await page.waitForTimeout(200)
  const latencies = await page.evaluate(() => window.__proto.stopLatency())
  const typedOk = (await page.evaluate(() => window.__proto.markdown())).includes(TYPED)
  return { loadMs, typedOk, keys: latencies.length, median: percentile(latencies, 50), p95: percentile(latencies, 95) }
}

async function checkRoundtrip(page, samples) {
  const results = []
  for (const sample of samples) {
    const result = await page.evaluate((s) => window.__proto.roundtrip(s), sample)
    await page.waitForTimeout(400)
    // 载入后没有任何用户操作，这个数必须是 0，否则“打开就会触发保存”
    const editsAfterLoad = await page.evaluate(() => window.__proto.edits())
    results.push({ sample, ...result, editsAfterLoad })
  }
  return results
}

async function checkCodeBlock(page) {
  await page.evaluate(() => window.__proto.loadText('前文\n\n```python\nx = 1\n```\n\n后文\n'))
  await page.locator(CODE_AREA).first().click()
  await page.keyboard.press(LINE_START)
  await page.keyboard.press('Tab')
  await page.keyboard.type('Z')
  const afterTab = await page.evaluate(() => window.__proto.markdown())
  const tabIndents = /^(\t| {2,})Zx = 1$/m.test(afterTab)

  await page.evaluate(() => window.__proto.loadText('前文\n\n```python\nx = 1\n```\n\n后文\n'))
  await page.locator(CODE_AREA).first().click()
  await page.keyboard.press(LINE_START)
  await page.evaluate((text) => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, `${CODE}\n`)
  await page.waitForTimeout(200)
  const afterPaste = await page.evaluate(() => window.__proto.markdown())
  return { tabIndents, pasteKeepsIndent: afterPaste.includes(`${CODE}\nx = 1`), afterTab, afterPaste }
}

async function pasteImage(page) {
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 48
    canvas.getContext('2d').fillRect(0, 0, 64, 48)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    const data = new DataTransfer()
    data.items.add(new File([blob], 'shot.png', { type: 'image/png' }))
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  })
}

async function checkImagePaste(page) {
  const prepare = async () => {
    await page.evaluate(() => window.__proto.loadText('第一段\n\n第二段\n'))
    await page.locator('#editor .ProseMirror > p').first().click()
  }
  await prepare()
  await pasteImage(page)
  await page.waitForTimeout(300)
  const previewShown = (await page.locator('#editor img[src^="blob:"]').count()) > 0
  const markdownWhileUploading = await page.evaluate(() => window.__proto.markdown())
  await page.locator('#editor .ProseMirror > p').last().click()
  await page.keyboard.type('继续输入')
  const canTypeWhileUploading = (await page.evaluate(() => window.__proto.markdown())).includes('继续输入')
  await page.waitForTimeout(UPLOAD_WAIT_MS)
  const markdownAfterUpload = await page.evaluate(() => window.__proto.markdown())
  const imageLoaded = await page.evaluate(() => {
    const img = document.querySelector('#editor img[src^="/files/"]')
    return Boolean(img && img.complete && img.naturalWidth > 0)
  })

  await prepare()
  await page.evaluate(() => window.__proto.setUploadMode('fail'))
  await pasteImage(page)
  await page.waitForTimeout(UPLOAD_WAIT_MS)
  const failureMarked = (await page.locator('#editor .upload-preview.is-failed, #editor img[title="上传失败"]').count()) > 0
  const markdownAfterFailure = await page.evaluate(() => window.__proto.markdown())
  await page.evaluate(() => window.__proto.setUploadMode('ok'))

  return {
    previewShown,
    canTypeWhileUploading,
    replacedWithUrl: /!\[[^\]]*\]\(\/files\/[0-9a-f]{32}\.png\)/.test(markdownAfterUpload) && !markdownAfterUpload.includes('blob:'),
    imageLoaded,
    failureMarked,
    blobInMarkdownWhileUploading: markdownWhileUploading.includes('blob:'),
    blobInMarkdownAfterFailure: markdownAfterFailure.includes('blob:'),
  }
}

await build({ logLevel: 'warn' })
const server = await preview({ preview: { port: PORT, strictPort: true, host: '127.0.0.1' }, logLevel: 'warn' })
const browser = await chromium.launch({ channel: 'chrome' })
const report = {}
try {
  for (const name of EDITORS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => {
      // 样本里的图片地址不存在、以及故意制造的上传失败，都会产生预期内的报错，不记入
      if (message.type() === 'error' && !/Failed to load resource|上传失败/.test(message.text())) errors.push(message.text())
    })
    await page.goto(`${BASE}/${name}.html`)
    await page.waitForFunction(() => window.__proto !== undefined)
    const samples = await page.evaluate(() => window.__proto.samples)

    const result = { initialGzipKb: Math.round(initialGzipBytes(name) / 1024) }
    result.latencyShort = await measureLatency(page, name, 'syntax.md')
    result.latencyLong = await measureLatency(page, name, LONG_SAMPLE)
    if (name !== 'plain') {
      result.roundtrip = await checkRoundtrip(page, samples)
      result.codeBlock = await checkCodeBlock(page)
      result.imagePaste = await checkImagePaste(page)
    }
    result.errors = errors
    report[name] = result
    await page.close()
  }
} finally {
  await browser.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}

mkdirSync('report', { recursive: true })
writeFileSync('report/report.json', JSON.stringify(report, null, 2))

const mark = (ok) => (ok ? '通过' : '不通过')
for (const name of EDITORS) {
  const r = report[name]
  console.log(`\n===== ${name} =====`)
  const extraKb = r.initialGzipKb - report.plain.initialGzipKb
  console.log(`首屏体积（gzip）：${r.initialGzipKb} KB${name === 'plain' ? '' : `，比纯文本框多 ${extraKb} KB`}`)
  console.log(`输入延迟（短文）：中位 ${r.latencyShort.median} ms，p95 ${r.latencyShort.p95} ms`)
  console.log(`输入延迟（长文）：中位 ${r.latencyLong.median} ms，p95 ${r.latencyLong.p95} ms，载入 ${r.latencyLong.loadMs} ms`)
  if (name === 'plain') continue
  const lossy = r.roundtrip.filter((item) => !item.equal)
  const selfEdits = r.roundtrip.filter((item) => item.editsAfterLoad > 0)
  const image = r.imagePaste
  console.log(`1 往返无损：${mark(lossy.length === 0 && selfEdits.length === 0)}（${r.roundtrip.length} 个样本，${lossy.length} 个有内容差异，${selfEdits.length} 个载入后自己触发了编辑）`)
  for (const item of lossy) {
    console.log(`    ${item.sample}`)
    for (const d of item.differences) console.log(`      ${d.path}\n        原文：${d.expected}\n        取回：${d.actual}`)
  }
  console.log(`2 长文性能：${mark(r.latencyLong.typedOk && r.latencyLong.p95 <= LATENCY_LIMIT_MS)}（p95 不超过 ${LATENCY_LIMIT_MS} ms 算通过）`)
  console.log(`3 代码块：${mark(r.codeBlock.tabIndents && r.codeBlock.pasteKeepsIndent)}（Tab 缩进 ${mark(r.codeBlock.tabIndents)}，粘贴保留缩进 ${mark(r.codeBlock.pasteKeepsIndent)}；切换语言需手动确认）`)
  console.log(`4 图片粘贴：${mark(image.previewShown && image.canTypeWhileUploading && image.replacedWithUrl && image.imageLoaded && image.failureMarked)}（立即预览 ${mark(image.previewShown)}，上传中可继续输入 ${mark(image.canTypeWhileUploading)}，成功后换成正式地址 ${mark(image.replacedWithUrl && image.imageLoaded)}，失败有标记 ${mark(image.failureMarked)}）`)
  console.log(`    上传中取出的 Markdown 是否带 blob: 地址：${image.blobInMarkdownWhileUploading ? '是' : '否'}；失败后：${image.blobInMarkdownAfterFailure ? '是' : '否'}`)
  if (r.errors.length) console.log(`页面报错：\n    ${r.errors.join('\n    ')}`)
}
console.log('\n第 5 条（手机输入）和第 6 条（手感）需要手动完成。完整数据在 report/report.json。')
````

- [ ] **Step 11: 类型检查**

Run: `pnpm typecheck`
Expected: 无输出。

- [ ] **Step 12: 只跑纯文本基线，确认整条流程可用**

Run: `pnpm check plain`
Expected: 输出里有下面这样的一段（数字会有几毫秒的浮动），没有报错堆栈：

```
===== plain =====
首屏体积（gzip）：38 KB
输入延迟（短文）：中位 12 ms，p95 25 ms
输入延迟（长文）：中位 18 ms，p95 32 ms，载入 0 ms
```

如果报 `Chromium distribution 'chrome' is not found`，说明本机没有装 Google Chrome，停下来告诉作者，不要改成下载浏览器。

- [ ] **Step 13: 提交**

```bash
cd /Users/lixin/project/yining-note
git add prototypes/editor/vite.config.ts prototypes/editor/index.html prototypes/editor/plain.html prototypes/editor/src/adapter.ts prototypes/editor/src/plain.ts prototypes/editor/src/entry-plain.ts prototypes/editor/src/harness.ts prototypes/editor/src/harness.css prototypes/editor/samples/syntax.md prototypes/editor/scripts/check.mjs
git commit -m "feat: 编辑器对比原型的测试页面和自动检查脚本"
```

---

### Task 3: Milkdown 适配器

**Files:**
- Create: `prototypes/editor/src/milkdown.ts`
- Create: `prototypes/editor/src/entry-milkdown.ts`
- Create: `prototypes/editor/milkdown.html`

> **执行记录（2026-11-19）**：任务复查后做了两处修正，下面的代码是修正前的版本，以仓库里的文件为准。
> 1. `src/milkdown.ts`：`setMarkdown` 在 `replaceAll` 之后、仍在 `loading` 窗口内发一次空事务，消化 Crepe trailing 插件补的空尾段落（提交见 `git log`，信息以 `fix: Milkdown 载入时消化` 开头）。
> 2. 检查脚本增加了结尾是列表/代码块/引用/表格的样本，往返检查在读 `edits()` 前会移动一次光标；延迟测量在输入后确认触发了用户编辑回调（提交 `38b5b39`）。
> 3. 体积数字仍含运行时关掉的功能（约 80 KB 的 KaTeX），结论里会注明，适配器不为此改成 `CrepeBuilder`。
>
> 示例输出里“2 个样本”现为 6 个；长文延迟与载入耗时按新长文样本测，数字会不同。

**Interfaces:**
- Consumes: `CreateEditor`（`src/adapter.ts`）、`start`（`src/harness.ts`）
- Produces: `createEditor: CreateEditor`（`src/milkdown.ts`）。上传中的本地预览元素是 `.upload-preview`，失败后带 `.is-failed`，`scripts/check.mjs` 靠这两个类名判断。

- [ ] **Step 1: 创建 `src/milkdown.ts`**

用的是 Milkdown 的整合包 Crepe：自带代码块（内部是 CodeMirror，有语言选择）、表格、任务列表、选中文字的格式条和斜杠菜单。几个要点：
- 用户编辑的判定放在一个 ProseMirror 插件里，在文档变化时同步触发；`setMarkdown` 期间用 `loading` 标记屏蔽。不用 Milkdown 自带的监听器，因为它是防抖后才回调的，没法和 `setMarkdown` 区分开。
- 图片上传沿用 Crepe 已经装好的上传插件，只替换它的占位元素和上传函数。

````ts
import { Crepe } from '@milkdown/crepe'
import { remarkStringifyOptionsCtx } from '@milkdown/kit/core'
import { uploadConfig } from '@milkdown/kit/plugin/upload'
import { Plugin } from '@milkdown/kit/prose/state'
import { Decoration } from '@milkdown/kit/prose/view'
import { $prose, replaceAll } from '@milkdown/kit/utils'
import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'
import type { CreateEditor } from './adapter'

export const createEditor: CreateEditor = async ({ root, upload }) => {
  const listeners: Array<() => void> = []
  let loading = false

  const crepe = new Crepe({
    root,
    defaultValue: '',
    features: {
      // 第一版不做数学公式
      [Crepe.Feature.Latex]: false,
      // ImageBlock 会把图片的替代文字改写成缩放比例（![截图] 变成 ![1.00]），往返有损，所以关掉
      [Crepe.Feature.ImageBlock]: false,
    },
  })

  // 用户编辑的判定：文档发生变化，且不是 setMarkdown 引起的
  const userEdit = $prose(
    () =>
      new Plugin({
        view: () => ({
          update(view, prevState) {
            if (!loading && !view.state.doc.eq(prevState.doc)) listeners.forEach((fn) => fn())
          },
        }),
      }),
  )

  let pendingBox: HTMLElement | null = null
  crepe.editor.use(userEdit).config((ctx) => {
    // 输出时沿用最常见的写法，减少与原文的差异
    ctx.update(remarkStringifyOptionsCtx, (prev) => ({ ...prev, bullet: '-' as const, rule: '-' as const }))
    // 粘贴或拖入图片：先显示本地预览，后台上传，成功后换成正式的图片节点。
    // 预览是装饰而不是文档内容，所以上传完成前不会出现在 getMarkdown() 的结果里。
    ctx.update(uploadConfig.key, (prev) => ({
      ...prev,
      uploadWidgetFactory: (pos, spec) => {
        const box = document.createElement('span')
        box.className = 'upload-preview'
        pendingBox = box
        return Decoration.widget(pos, box, spec)
      },
      // 上传插件创建完占位装饰后会立刻同步调用这里，所以 pendingBox 就是这次上传的占位
      uploader: async (files, schema) => {
        const box = pendingBox
        pendingBox = null
        const images = Array.from(files).filter((file) => file.type.startsWith('image/'))
        for (const file of images) {
          const img = document.createElement('img')
          img.src = URL.createObjectURL(file)
          box?.append(img)
        }
        try {
          const urls = await Promise.all(images.map(upload))
          return urls.map((src) => schema.nodes['image']!.createAndFill({ src })!)
        } catch (error) {
          box?.classList.add('is-failed')
          throw error
        }
      },
    }))
  })

  await crepe.create()

  return {
    setMarkdown(markdown) {
      loading = true
      try {
        crepe.editor.action(replaceAll(markdown, true))
      } finally {
        loading = false
      }
    },
    getMarkdown: () => crepe.getMarkdown(),
    onUserEdit(callback) {
      listeners.push(callback)
    },
    setReadonly(value) {
      crepe.setReadonly(value)
    },
    destroy() {
      void crepe.destroy()
    },
  }
}
````

- [ ] **Step 2: 创建 `src/entry-milkdown.ts`**

````ts
import { start } from './harness'
import { createEditor } from './milkdown'

void start('milkdown', createEditor)
````

- [ ] **Step 3: 创建 `milkdown.html`**

````html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>milkdown · 编辑器对比</title>
  </head>
  <body>
    <script type="module" src="/src/entry-milkdown.ts"></script>
  </body>
</html>
````

- [ ] **Step 4: 类型检查**

Run: `pnpm typecheck`
Expected: 无输出。

- [ ] **Step 5: 运行自动检查**

Run: `pnpm check milkdown`
Expected: 构建时会有一条 `Some chunks are larger than 500 kB` 的提示，可以忽略。`milkdown` 一段四项都是“通过”，没有“页面报错”：

```
===== milkdown =====
首屏体积（gzip）：473 KB，比纯文本框多 435 KB
输入延迟（短文）：中位 20 ms，p95 33 ms
输入延迟（长文）：中位 20 ms，p95 27 ms，载入 265 ms
1 往返无损：通过（2 个样本，0 个有内容差异，0 个载入后自己触发了编辑）
2 长文性能：通过（p95 不超过 50 ms 算通过）
3 代码块：通过（Tab 缩进 通过，粘贴保留缩进 通过；切换语言需手动确认）
4 图片粘贴：通过（立即预览 通过，上传中可继续输入 通过，成功后换成正式地址 通过，失败有标记 通过）
    上传中取出的 Markdown 是否带 blob: 地址：否；失败后：否
```

- [ ] **Step 6: 提交**

```bash
cd /Users/lixin/project/yining-note
git add prototypes/editor/src/milkdown.ts prototypes/editor/src/entry-milkdown.ts prototypes/editor/milkdown.html
git commit -m "feat: 编辑器对比原型加入 Milkdown"
```

---

### Task 4: Tiptap 适配器

**Files:**
- Create: `prototypes/editor/src/tiptap.ts`
- Create: `prototypes/editor/src/tiptap.css`
- Create: `prototypes/editor/src/entry-tiptap.ts`
- Create: `prototypes/editor/tiptap.html`

**Interfaces:**
- Consumes: `CreateEditor`（`src/adapter.ts`）、`start`（`src/harness.ts`）
- Produces: `createEditor: CreateEditor`（`src/tiptap.ts`）。上传失败的图片带 `title="上传失败"`，`scripts/check.mjs` 靠它判断。

- [ ] **Step 1: 创建 `src/tiptap.ts`**

Tiptap 是无界面的内核，功能靠扩展拼出来：`StarterKit`（段落、标题、粗斜体、列表、引用、链接等）、带高亮的代码块、图片、表格、任务列表，再加官方的 `@tiptap/markdown` 负责 Markdown 的读写。几个要点：
- 代码块没有自带界面，这里用节点视图加了一个最简单的语言下拉框，用来验证“切换语言”做得到，也让作者体会需要自己补多少界面。
- 图片上传没有现成的插件，自己处理粘贴和拖入：先插入一个地址为 `blob:` 的图片节点，上传成功后把地址换掉。

````ts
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
````

- [ ] **Step 2: 创建 `src/tiptap.css`**

Tiptap 不带任何样式，Milkdown 是带全套样式的。不补样式的话手感对比不公平，所以补到排版清楚的程度。

````css
/* Tiptap 不带样式。这里只补到“能公平比较手感”的程度，不追求最终视觉。 */
.tiptap {
  outline: none;
  font-size: 17px;
  line-height: 1.75;
  color: #1f1d1a;
}
.tiptap > * + * { margin-top: 0.9em; }
.tiptap h1 { font-size: 1.9em; line-height: 1.3; }
.tiptap h2 { font-size: 1.45em; line-height: 1.35; }
.tiptap h3 { font-size: 1.2em; }
.tiptap code { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 0.88em; }
.tiptap :not(pre) > code { padding: 0.1em 0.35em; border-radius: 4px; background: #efece4; }
.tiptap blockquote { margin-left: 0; padding-left: 1em; border-left: 3px solid #d9d4c7; color: #5c574e; }
.tiptap hr { border: 0; border-top: 1px solid #d9d4c7; margin: 1.6em 0; }
.tiptap img { max-width: 100%; border-radius: 6px; }
.tiptap img[src^='blob:'] { opacity: 0.6; }
.tiptap img[title='上传失败'] { outline: 2px solid #b4412f; opacity: 0.6; }
.tiptap ul, .tiptap ol { padding-left: 1.4em; }
.tiptap ul[data-type='taskList'] { list-style: none; padding-left: 0; }
.tiptap ul[data-type='taskList'] li { display: flex; gap: 0.5em; }
.tiptap ul[data-type='taskList'] li > div { flex: 1; }
.tiptap table { border-collapse: collapse; width: 100%; }
.tiptap th, .tiptap td { border: 1px solid #d9d4c7; padding: 0.35em 0.7em; text-align: left; vertical-align: top; }
.tiptap th { background: #f3f0e8; }

.tiptap .code-block { border: 1px solid #e3dfd3; border-radius: 8px; background: #f7f5ef; }
.tiptap .code-block select { margin: 6px 8px 0; font-size: 12px; }
.tiptap .code-block pre { margin: 0; padding: 8px 14px 12px; overflow-x: auto; line-height: 1.6; tab-size: 4; }
.tiptap .hljs-comment, .tiptap .hljs-quote { color: #8a8478; }
.tiptap .hljs-keyword, .tiptap .hljs-selector-tag, .tiptap .hljs-built_in { color: #a23b2a; }
.tiptap .hljs-string, .tiptap .hljs-attr { color: #3f6b3a; }
.tiptap .hljs-number, .tiptap .hljs-literal { color: #9a5b12; }
.tiptap .hljs-title, .tiptap .hljs-section, .tiptap .hljs-type { color: #2c5f8a; }
````

- [ ] **Step 3: 创建 `src/entry-tiptap.ts`**

````ts
import { start } from './harness'
import { createEditor } from './tiptap'

void start('tiptap', createEditor)
````

- [ ] **Step 4: 创建 `tiptap.html`**

````html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>tiptap · 编辑器对比</title>
  </head>
  <body>
    <script type="module" src="/src/entry-tiptap.ts"></script>
  </body>
</html>
````

- [ ] **Step 5: 类型检查**

Run: `pnpm typecheck`
Expected: 无输出。

- [ ] **Step 6: 运行自动检查**

Run: `pnpm check tiptap`
Expected: `tiptap` 一段第 2、3、4 项“通过”；第 1 项“不通过”，差异位置是 `root > paragraph[5]`（就是样本里带 `<T>` 的那一段）。这是预期的发现，原样保留，不要修改样本或比较函数：

```
===== tiptap =====
首屏体积（gzip）：246 KB，比纯文本框多 208 KB
输入延迟（短文）：中位 12 ms，p95 26 ms
输入延迟（长文）：中位 15 ms，p95 27 ms，载入 124 ms
1 往返无损：不通过（2 个样本，2 个有内容差异，0 个载入后自己触发了编辑）
    syntax.md
      root > paragraph[5]
        原文：{"type":"paragraph","children":["text","html","text"]}
        取回：{"type":"paragraph","children":["text"]}
…
2 长文性能：通过（p95 不超过 50 ms 算通过）
3 代码块：通过（Tab 缩进 通过，粘贴保留缩进 通过；切换语言需手动确认）
4 图片粘贴：通过（立即预览 通过，上传中可继续输入 通过，成功后换成正式地址 通过，失败有标记 通过）
    上传中取出的 Markdown 是否带 blob: 地址：是；失败后：是
```

- [ ] **Step 7: 提交**

```bash
cd /Users/lixin/project/yining-note
git add prototypes/editor/src/tiptap.ts prototypes/editor/src/tiptap.css prototypes/editor/src/entry-tiptap.ts prototypes/editor/tiptap.html
git commit -m "feat: 编辑器对比原型加入 Tiptap"
```

---

### Task 5: 用作者的真实笔记检查

设计文档要求用真实笔记验证往返无损。旧系统的笔记在 MySQL 的 `note` 表（`id`、`user_id`、`content` 等列），用户在 `user` 表（`username` 列）。

**作者已经决定（2026-11-19）**：真实笔记在本机 MySQL（`127.0.0.1:3306` 的 `note` 库）；允许从旧项目的配置文件 `/Users/lixin/project/note-service/src/main/resources/application.yml` 读取数据库账号密码用于这次导出。密码只能像 Step 2 那样从配置文件取出后直接放进环境变量：不要打印到终端，不要写进任何文件（包括报告），不要出现在提交里；也不要用 `cat`、`grep` 等方式查看这个配置文件的内容，里面还有别的密钥。

**Files:**
- Create: `prototypes/editor/scripts/export_legacy.py`
- 产生（不进版本库）：`prototypes/editor/samples/real/*.md`、`prototypes/editor/report/report.json`

**Interfaces:**
- Consumes: `pnpm check`（Task 2）、`samples/` 下的 `.md` 会被测试页面自动收进样本列表
- Produces: `report/report.json`，Task 7 写结论时要用

- [ ] **Step 1: 创建 `scripts/export_legacy.py`**

````python
# /// script
# requires-python = ">=3.11"
# dependencies = ["pymysql>=1.1"]
# ///
"""把旧库里作者的笔记正文导出成 Markdown 文件，作为编辑器对比的真实样本。

在 prototypes/editor 目录下运行：

    LEGACY_DB_USER=... LEGACY_DB_PASSWORD=... LEGACY_USERNAME=... uv run scripts/export_legacy.py

不设置 LEGACY_USERNAME 时只列出旧库里的用户和各自的笔记数，不导出。
可选环境变量：LEGACY_DB_HOST（默认 127.0.0.1）、LEGACY_DB_PORT（默认 3306）、LEGACY_DB_NAME（默认 note）。
文件写到 samples/real/，这个目录已被 .gitignore 忽略，不会进入版本库。
"""

import os
from pathlib import Path

import pymysql

OUT_DIR = Path(__file__).resolve().parent.parent / "samples" / "real"

QUERY = """
    SELECT n.id, n.content
    FROM note n JOIN `user` u ON u.id = n.user_id
    WHERE u.username = %s AND n.content IS NOT NULL AND n.content <> ''
    ORDER BY n.id
"""

USERS_QUERY = """
    SELECT u.username, COUNT(n.id)
    FROM `user` u LEFT JOIN note n ON n.user_id = u.id
    GROUP BY u.id, u.username
    ORDER BY COUNT(n.id) DESC
"""


def main() -> None:
    connection = pymysql.connect(
        host=os.environ.get("LEGACY_DB_HOST", "127.0.0.1"),
        port=int(os.environ.get("LEGACY_DB_PORT", "3306")),
        user=os.environ["LEGACY_DB_USER"],
        password=os.environ["LEGACY_DB_PASSWORD"],
        database=os.environ.get("LEGACY_DB_NAME", "note"),
        charset="utf8mb4",
    )
    username = os.environ.get("LEGACY_USERNAME")
    with connection, connection.cursor() as cursor:
        if not username:
            cursor.execute(USERS_QUERY)
            print("没有设置 LEGACY_USERNAME。旧库里的用户和笔记数：")
            for name, count in cursor.fetchall():
                print(f"  {name}: {count} 篇")
            return
        cursor.execute(QUERY, (username,))
        rows = cursor.fetchall()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for note_id, content in rows:
        (OUT_DIR / f"{note_id}.md").write_text(content, encoding="utf-8")

    lengths = sorted(len(content) for _, content in rows)
    print(f"导出 {len(rows)} 篇到 {OUT_DIR}")
    if lengths:
        print(f"最长 {lengths[-1]} 字，中位 {lengths[len(lengths) // 2]} 字，合计 {sum(lengths)} 字")


if __name__ == "__main__":
    main()
````

- [ ] **Step 2: 从旧配置取出数据库账号，确定作者的用户名，运行导出**

先把账号密码放进当前终端的环境变量。这条命令没有任何输出，密码不会显示出来：

```bash
eval "$(uv run --quiet --with pyyaml python - <<'EOF'
import shlex
import yaml

with open("/Users/lixin/project/note-service/src/main/resources/application.yml", encoding="utf-8") as f:
    datasource = yaml.safe_load(f)["spring"]["datasource"]
print(f"export LEGACY_DB_USER={shlex.quote(str(datasource['username']))}")
print(f"export LEGACY_DB_PASSWORD={shlex.quote(str(datasource['password']))}")
EOF
)"
```

再列出旧库里的用户：

Run: `uv run scripts/export_legacy.py`
Expected: 打印“没有设置 LEGACY_USERNAME。旧库里的用户和笔记数：”和每个用户一行。

只有一个用户有笔记时，就用这个用户名。有笔记的用户不止一个时，停下来把这份列表交给作者，由作者指出哪个是他本人，不要自己猜。

确定用户名后导出（把 `作者的用户名` 换成实际的用户名）：

Run: `LEGACY_USERNAME=作者的用户名 uv run scripts/export_legacy.py`
Expected: 打印 `导出 N 篇到 …/samples/real` 和最长、中位、合计字数，N 等于上一步列表里该用户的笔记数或略少（正文为空的不导出）。

如果这几条命令不是在同一个终端会话里执行的，环境变量会丢失，需要重新执行第一条。

- [ ] **Step 3: 确认真实笔记没有进入版本库**

Run: `cd /Users/lixin/project/yining-note && git status --short`
Expected: 只看到 `?? prototypes/editor/scripts/export_legacy.py`，没有任何 `samples/real` 下的文件。

- [ ] **Step 4: 跑完整检查**

Run: `cd /Users/lixin/project/yining-note/prototypes/editor && pnpm check`
Expected: 三段输出都完整打印，样本数等于真实笔记数加 2。每个样本要等 0.4 秒确认没有自发编辑，笔记多时整体会跑几分钟。

- [ ] **Step 5: 逐条归类往返差异**

对每个编辑器，把输出里“有内容差异”的样本按原因归类（同一种原因只算一类），每类判成下面两种之一：

- **内容丢失或可见内容改变**：例如文字、代码、图片丢失，缩进被改，勾选状态丢失，标签被丢掉。出现任何一类，该编辑器第 1 条不通过。
- **可接受的改写**：取回的 Markdown 显示出来的内容和原文显示出来的内容一致，只是写法变了。例如 `<T>` 变成 `&lt;T&gt;`（显示出来都是 `<T>`）。

判断拿不准时，在对应页面的“样本”下拉框里选中那篇笔记，点“往返检查”和“查看 Markdown”对照原文看。

如果某类“内容丢失”能只靠调整该编辑器的配置项解决（像本计划里关掉 ImageBlock、设置序列化选项那样），就改适配器、重跑 `pnpm check` 确认，并记下改了什么。需要自己重写解析或序列化逻辑才能解决的，不要做，直接记为不通过。

把归类结果整理成下面的格式，Task 7 要用：

```
Milkdown：N 篇中 X 篇有差异
  - （原因）：（篇数），（内容丢失 / 可接受的改写），（一个例子：原文片段 → 取回片段）
Tiptap：N 篇中 Y 篇有差异
  - …
载入后自发编辑：Milkdown（篇数），Tiptap（篇数）
```

- [ ] **Step 6: 提交**

```bash
cd /Users/lixin/project/yining-note
git add prototypes/editor/scripts/export_legacy.py
# 如果 Step 5 改了适配器，把改动的文件一起加上
git commit -m "feat: 编辑器对比原型支持导出旧笔记作为样本"
```

---

### Task 6: 手动评估（由作者完成）

第 5 条（手机输入）、第 6 条（手感）和第 3 条里的“切换语言”没法自动化，需要作者亲自操作。执行者负责启动服务、给出地址、逐项收集结果。

**Files:** 无改动。

**Interfaces:**
- Consumes: `pnpm dev`（Task 1 的脚本）、三个页面
- Produces: 一份手动评估记录，Task 7 要用

- [ ] **Step 1: 启动开发服务**

Run: `pnpm dev`
Expected: 输出 `Local: http://localhost:5173/` 和 `Network: http://<局域网 IP>:5173/`。记下 Network 地址。服务运行期间，同一局域网内的设备都能访问这个页面和模拟上传接口，评估结束后要关掉。

- [ ] **Step 2: 电脑上确认代码块切换语言**

在 `http://localhost:5173/milkdown.html` 和 `/tiptap.html` 各做一遍：找到样本里的 Java 代码块，把语言改成 Python（Milkdown 点代码块顶部的语言名，Tiptap 用代码块上方的下拉框），确认高亮配色随之变化；再点“查看 Markdown”，确认围栏变成了 ```` ```python ````。

记录：两边各自是否做得到。

- [ ] **Step 3: 电脑上各写十分钟**

两个页面各用十分钟，按平时记笔记的方式写：打标题、列表、任务列表，贴一段真实代码，用系统截图后直接粘贴，选中文字加粗，插入表格，撤销重做。在“样本”里切到“（生成）长文”，在中间位置连续打一段中文。

记录：每个编辑器的主观评分（1 至 5 分）、最不舒服的地方、遇到的 bug。

- [ ] **Step 4: 手机上检查中文输入**

手机和电脑连同一个 Wi-Fi，用手机浏览器打开 Step 1 记下的 Network 地址。iOS Safari 必测；有 Android 设备就再测 Android Chrome，没有则记“未测”。两个编辑器页面各做一遍：

1. 用拼音输入法在段落里连续输入两三句话，中间选词、删字、再继续输入。
2. 在列表里输入几项并换行；在任务列表里勾选一项。
3. 在代码块里输入两行代码并换行。
4. 长按粘贴一段文字；从相册复制一张图片粘贴进去。

对每一项记录是否正常。只要出现下面任何一种，该编辑器第 5 条不通过：重复出字、丢字、候选词被打断、光标跳到别处、键盘反复收起弹出、换行后内容错位。

- [ ] **Step 5: 关闭开发服务**

在运行 `pnpm dev` 的终端按 Ctrl+C。
Run: `lsof -nP -iTCP:5173 -sTCP:LISTEN`
Expected: 无输出。

- [ ] **Step 6: 整理手动评估记录**

```
切换语言：Milkdown（能 / 不能），Tiptap（能 / 不能）
手感评分：Milkdown（1-5），Tiptap（1-5）；各自最不舒服的地方：…
手机输入：
  iOS Safari：Milkdown（通过 / 不通过：现象），Tiptap（通过 / 不通过：现象）
  Android Chrome：Milkdown（…），Tiptap（…）或 未测
```

---

### Task 7: 得出结论并写回设计文档

**Files:**
- Modify: `docs/superpowers/specs/2026-11-19-yining-note-design.md`（4.2 的选型表、4.3 节末尾）

**Interfaces:**
- Consumes: `prototypes/editor/report/report.json`、Task 5 Step 5 的差异归类、Task 6 Step 6 的手动评估记录
- Produces: 选定的编辑器内核，阶段 1 的实施计划以它为前提

- [ ] **Step 1: 按规则得出结论**

逐条判定两个候选的第 1 至 5 条：

| 条目 | 通过的条件 | 数据来源 |
|---|---|---|
| 1 往返无损 | 没有“内容丢失或可见内容改变”类的差异，且载入后自发编辑为 0 篇 | Task 5 |
| 2 长文性能 | 长文输入延迟 p95 不超过 50 ms，且作者在长文里打字没有感到卡顿 | `report.json` 的 `latencyLong`、Task 6 Step 3 |
| 3 代码块 | Tab 缩进、粘贴保留缩进、切换语言都做得到 | `report.json` 的 `codeBlock`、Task 6 Step 2 |
| 4 图片粘贴 | 立即预览、上传中可继续输入、成功后换成正式地址、失败有标记 | `report.json` 的 `imagePaste` |
| 5 手机输入 | iOS Safari 通过；测了 Android Chrome 的话也要通过 | Task 6 Step 4 |

然后：
- 只有一个候选五条全过：选它。
- 两个都全过：选手感评分高的；评分相同选 Milkdown。
- 两个都有不通过的条目：**停下来**，把各自不通过的条目和具体现象告诉作者，由作者决定是放宽某一条、换一种集成方式重测，还是考虑别的候选。不要自己挑一个。

- [ ] **Step 2: 把结论写进设计文档 4.3 节末尾**

在 4.3 节最后一段（“与内核无关的约束…”）之后追加一个小节，表格和列表里的每一项都填实际结果：

```markdown
#### 对比结论（填写日期）

选定：（Milkdown 或 Tiptap）。

| 条目 | Milkdown | Tiptap |
|---|---|---|
| 1 往返无损 | （通过 / 不通过；N 篇真实笔记中有差异的篇数和原因） | |
| 2 长文性能 | （p95 毫秒数；纯文本基线的 p95） | |
| 3 代码块 | | |
| 4 图片粘贴 | | |
| 5 手机输入 | （测了哪些设备和浏览器） | |
| 6 手感 | （评分和一句话理由） | |
| 7 体积 | （首屏 gzip 比纯文本框多多少 KB） | |

选定方案带入正式工程的做法：

- （逐条列出原型里验证过、正式工程要照做的配置和做法，例如关掉了哪些功能、序列化选项、用户编辑怎么判定、图片上传占位怎么实现）

已知并接受的问题：

- （逐条列出“可接受的改写”和手动评估中发现但不影响选型的问题）

原型代码在 `prototypes/editor/`，只作参考，不进入正式工程。
```

- [ ] **Step 3: 更新 4.2 的选型表**

把 4.2 表格里的这一行：

```markdown
| 编辑器 | Milkdown 或 Tiptap | 由原型对比决定，见 4.3 |
```

改成（填选定的那个）：

```markdown
| 编辑器 | （选定的内核） | 对比结论见 4.3 |
```

- [ ] **Step 4: 检查文档里没有留下未填的括号说明**

Run: `cd /Users/lixin/project/yining-note && rg -n '（填写日期）|（选定的内核）|（通过 / 不通过|（逐条列出|（评分和一句话|（p95 毫秒数|（测了哪些|（首屏 gzip' docs/superpowers/specs/2026-11-19-yining-note-design.md`
Expected: 无输出。

- [ ] **Step 5: 提交**

```bash
cd /Users/lixin/project/yining-note
git add docs/superpowers/specs/2026-11-19-yining-note-design.md
git commit -m "docs: 记录编辑器内核的对比结论"
```

- [ ] **Step 6: 向作者汇报**

说明选了哪个、每条的结果、已知并接受的问题。阶段 0 到此完成，下一步是写阶段 1（核心写作）的实施计划。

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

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
  const chars = await page.evaluate((s) => window.__proto.sampleSize(s), sample)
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
  const edits = await page.evaluate(() => window.__proto.edits())
  if (!typedOk || latencies.length !== TYPED.length) {
    throw new Error(`${name} 的输入延迟测量无效（${sample}）：记录到 ${latencies.length}/${TYPED.length} 次按键，输入的文字${typedOk ? '已' : '没有'}进入编辑器`)
  }
  if (edits === 0) throw new Error(`${name} 输入后没有触发用户编辑回调（${sample}）`)
  return { loadMs, chars, typedOk, keys: latencies.length, median: percentile(latencies, 50), p95: percentile(latencies, 95) }
}

async function checkRoundtrip(page, samples) {
  const results = []
  for (const sample of samples) {
    const result = await page.evaluate((s) => window.__proto.roundtrip(s), sample)
    await page.waitForTimeout(400)
    // 把光标放进去再动一下，不改内容。有的编辑器要等到这时才补结尾的空段落，这不能算用户编辑
    await page.locator('#editor .ProseMirror').first().focus()
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(200)
    // 载入后只移动过光标，没有改内容，这个数必须是 0，否则“打开就会触发保存”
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
  console.log(`输入延迟（长文，${r.latencyLong.chars} 字不计空白）：中位 ${r.latencyLong.median} ms，p95 ${r.latencyLong.p95} ms，载入 ${r.latencyLong.loadMs} ms`)
  if (name === 'plain') continue
  const lossy = r.roundtrip.filter((item) => !item.equal)
  const selfEdits = r.roundtrip.filter((item) => item.editsAfterLoad > 0)
  const image = r.imagePaste
  console.log(`1 往返无损：${mark(lossy.length === 0 && selfEdits.length === 0)}（${r.roundtrip.length} 个样本，${lossy.length} 个有内容差异，${selfEdits.length} 个载入后自己触发了编辑）`)
  for (const item of lossy) {
    console.log(`    ${item.sample}`)
    for (const d of item.differences) console.log(`      ${d.path}\n        原文：${d.expected}\n        取回：${d.actual}`)
  }
  for (const item of selfEdits) console.log(`    ${item.sample}：载入后触发了 ${item.editsAfterLoad} 次编辑`)
  console.log(`2 长文性能：${mark(r.latencyLong.typedOk && r.latencyLong.p95 <= LATENCY_LIMIT_MS)}（p95 不超过 ${LATENCY_LIMIT_MS} ms 算通过）`)
  console.log(`3 代码块：${mark(r.codeBlock.tabIndents && r.codeBlock.pasteKeepsIndent)}（Tab 缩进 ${mark(r.codeBlock.tabIndents)}，粘贴保留缩进 ${mark(r.codeBlock.pasteKeepsIndent)}；切换语言需手动确认）`)
  console.log(`4 图片粘贴：${mark(image.previewShown && image.canTypeWhileUploading && image.replacedWithUrl && image.imageLoaded && image.failureMarked)}（立即预览 ${mark(image.previewShown)}，上传中可继续输入 ${mark(image.canTypeWhileUploading)}，成功后换成正式地址 ${mark(image.replacedWithUrl && image.imageLoaded)}，失败有标记 ${mark(image.failureMarked)}）`)
  console.log(`    上传中取出的 Markdown 是否带 blob: 地址：${image.blobInMarkdownWhileUploading ? '是' : '否'}；失败后：${image.blobInMarkdownAfterFailure ? '是' : '否'}`)
  if (r.errors.length) console.log(`页面报错：\n    ${r.errors.join('\n    ')}`)
}
console.log('\n第 5 条（手机输入）和第 6 条（手感）需要手动完成。完整数据在 report/report.json。')

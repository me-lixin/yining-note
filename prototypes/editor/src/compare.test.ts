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

  it('只有换行符不同（CRLF 与 LF）', () => {
    const lf = '第一行\n第二行\n\n```js\nlet a\nlet b\n```\n'
    expect(compareMarkdown(lf.replaceAll('\n', '\r\n'), lf).equal).toBe(true)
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

  it('长代码块靠后的改动：两边的摘录要能看出不同', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `    line_${i} = ${i}`)
    const changed = lines.map((line, i) => (i === 35 ? line.trimStart() : line))
    const fence = (body: string[]) => '```python\n' + body.join('\n') + '\n```\n'
    const result = compareMarkdown(fence(lines), fence(changed))
    expect(result.differences).toHaveLength(1)
    const difference = result.differences[0]!
    expect(difference.path).toBe('root > code[0]')
    expect(difference.expected).not.toBe(difference.actual)
    expect(difference.expected).toContain('    line_35')
    expect(difference.actual).toContain('line_35')
    expect(difference.actual).not.toContain('    line_35')
    expect(difference.expected.length).toBeLessThanOrEqual(240)
  })

  it('长文里少了靠后的一段：要指出是哪一段', () => {
    const paragraphs = Array.from({ length: 30 }, (_, i) => `这是第 ${i} 段的内容`)
    const result = compareMarkdown(paragraphs.join('\n\n'), paragraphs.filter((_, i) => i !== 24).join('\n\n'))
    expect(result.differences).toHaveLength(1)
    const difference = result.differences[0]!
    expect(difference.path).toBe('root')
    expect(difference.expected).not.toBe(difference.actual)
    expect(difference.expected).toContain('第 24 段')
    expect(difference.actual).toContain('第 25 段')
  })
})

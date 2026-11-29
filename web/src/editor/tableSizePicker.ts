/** Yuque-style row×col picker. Click a cell to insert; Esc cancels. */
export function pickTableSize(): Promise<{ rows: number; cols: number } | null> {
  return new Promise((resolve) => {
    const max = 8
    let hoverRows = 3
    let hoverCols = 3
    let done = false

    const root = document.createElement('div')
    root.className = 'yn-table-picker-root'
    root.innerHTML = `
      <div class="yn-table-picker-dim"></div>
      <div class="yn-table-picker" role="dialog" aria-modal="true" aria-label="选择表格大小">
        <div class="yn-table-picker-title">插入表格</div>
        <div class="yn-table-picker-grid" role="grid" aria-label="行列选择"></div>
        <div class="yn-table-picker-label">3 × 3</div>
        <div class="yn-table-picker-hint">点击格子插入 · Esc 取消</div>
      </div>
    `
    document.body.append(root)

    const grid = root.querySelector('.yn-table-picker-grid') as HTMLElement
    const label = root.querySelector('.yn-table-picker-label') as HTMLElement
    const cells: HTMLButtonElement[] = []

    for (let r = 1; r <= max; r++) {
      for (let c = 1; c <= max; c++) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'yn-table-picker-cell'
        btn.dataset.r = String(r)
        btn.dataset.c = String(c)
        btn.addEventListener('pointerenter', () => paint(r, c))
        btn.addEventListener('click', () => finish({ rows: r, cols: c }))
        grid.append(btn)
        cells.push(btn)
      }
    }

    function paint(r: number, c: number) {
      hoverRows = r
      hoverCols = c
      label.textContent = `${r} × ${c}`
      for (const cell of cells) {
        const cr = Number(cell.dataset.r)
        const cc = Number(cell.dataset.c)
        cell.classList.toggle('is-on', cr <= r && cc <= c)
      }
    }

    function finish(value: { rows: number; cols: number } | null) {
      if (done) return
      done = true
      root.remove()
      document.removeEventListener('keydown', onKey, true)
      resolve(value)
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish(null)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        finish({ rows: hoverRows, cols: hoverCols })
      }
    }

    root.querySelector('.yn-table-picker-dim')!.addEventListener('click', () => finish(null))
    document.addEventListener('keydown', onKey, true)
    paint(3, 3)
  })
}

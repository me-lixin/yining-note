/** Flatten Crepe slash into one Yuque-style icon grid. No tabs, no group titles. */

function flattenMenu(menu: HTMLElement) {
  menu.classList.add('yn-slash-icons', 'yn-slash-flat')

  const tabGroup = menu.querySelector<HTMLElement>('.tab-group')
  if (tabGroup) tabGroup.hidden = true

  menu.querySelectorAll<HTMLElement>('.menu-groups > .menu-group').forEach((g) => {
    g.hidden = false
    const title = g.querySelector<HTMLElement>('h6')
    if (title) title.hidden = true
  })

  menu.querySelectorAll<HTMLElement>('.menu-group li').forEach((li) => {
    const span = li.querySelector('span:not(.milkdown-icon)')
    const label = (span?.textContent || '').trim()
    if (!label) return
    if (li.getAttribute('data-tip') !== label) li.setAttribute('data-tip', label)
    li.removeAttribute('title')
    li.setAttribute('aria-label', label)
  })
}

export function bindSlashMenuTabs(root: HTMLElement): () => void {
  const observeOpts: MutationObserverInit = {
    subtree: true,
    attributes: true,
    attributeFilter: ['data-show'],
    childList: true,
  }

  const observer = new MutationObserver(() => {
    observer.disconnect()
    try {
      root.querySelectorAll<HTMLElement>('.milkdown-slash-menu').forEach((menu) => {
        if (menu.getAttribute('data-show') === 'false') return
        flattenMenu(menu)
      })
    } finally {
      observer.takeRecords()
      observer.observe(root, observeOpts)
    }
  })

  observer.observe(root, observeOpts)
  root.querySelectorAll<HTMLElement>('.milkdown-slash-menu').forEach((menu) => {
    if (menu.getAttribute('data-show') !== 'false') flattenMenu(menu)
  })

  return () => {
    observer.disconnect()
  }
}

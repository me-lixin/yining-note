<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { searchNotes } from '@/api/search'
import type { NoteListItem } from '@/api/notes'
import { useWorkspaceStore } from '@/stores/workspace'
import UiIcon from './UiIcon.vue'

const open = defineModel<boolean>('open', { default: false })
const workspace = useWorkspaceStore()
const q = ref('')
const results = ref<NoteListItem[]>([])
const loading = ref(false)
const selected = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

const folderPath = computed(() => {
  const map = new Map(workspace.folders.map((f) => [f.id, f]))
  return (folderId: string | null) => {
    if (!folderId) return '未归类'
    const parts: string[] = []
    let id: string | null = folderId
    while (id) {
      const f = map.get(id)
      if (!f) break
      parts.unshift(f.name)
      id = f.parent_id
    }
    return parts.join(' / ') || '未归类'
  }
})

watch(open, async (v) => {
  if (v) {
    q.value = ''
    results.value = []
    selected.value = 0
    await nextTick()
    inputRef.value?.focus()
  }
})

watch(q, () => {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void runSearch(), 200)
})

watch(results, () => {
  selected.value = 0
})

async function runSearch() {
  const term = q.value.trim()
  if (!term) {
    results.value = []
    return
  }
  loading.value = true
  try {
    results.value = await searchNotes(term)
  } catch {
    results.value = []
  } finally {
    loading.value = false
  }
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function highlight(text: string): string {
  const term = q.value.trim()
  if (!term || !text) return text
  const re = new RegExp(`(${escapeRegExp(term)})`, 'ig')
  return text.replace(re, '<mark>$1</mark>')
}

async function pick(note: NoteListItem) {
  open.value = false
  const next = workspace.scopeForNoteFolder(note.folder_id)
  if (workspace.scope !== next) {
    await workspace.selectScope(next)
  }
  await workspace.selectNote(note.id)
}

function onKey(e: KeyboardEvent) {
  // Only bare Mod+K — leave Mod+Shift+K for editor「链接」
  if (
    (e.metaKey || e.ctrlKey) &&
    !e.shiftKey &&
    !e.altKey &&
    e.key.toLowerCase() === 'k'
  ) {
    e.preventDefault()
    open.value = !open.value
    return
  }
  if (!open.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    open.value = false
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (!results.value.length) return
    selected.value = (selected.value + 1) % results.value.length
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (!results.value.length) return
    selected.value = (selected.value - 1 + results.value.length) % results.value.length
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const note = results.value[selected.value]
    if (note) void pick(note)
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => {
  window.removeEventListener('keydown', onKey)
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <div v-if="open" class="pal-backdrop" @click.self="open = false">
    <div class="pal" role="dialog" aria-label="搜索">
      <div class="pal-input">
        <UiIcon name="search" />
        <input
          ref="inputRef"
          v-model="q"
          placeholder="搜索笔记…"
          autocomplete="off"
        />
        <kbd>esc</kbd>
      </div>
      <div class="pal-body">
        <div v-if="loading" class="pal-empty">搜索中…</div>
        <div v-else-if="q.trim() && !results.length" class="pal-empty">无结果</div>
        <div v-else-if="!q.trim()" class="pal-empty">输入关键字搜索标题和正文</div>
        <template v-else>
          <div class="pal-label">笔记</div>
          <button
            v-for="(n, i) in results"
            :key="n.id"
            type="button"
            class="pal-item"
            :class="{ 'is-sel': i === selected }"
            @click="pick(n)"
            @mouseenter="selected = i"
          >
            <div class="row">
              <span class="t" v-html="highlight(n.title.trim() || '无标题')" />
              <span class="path">{{ folderPath(n.folder_id) }}</span>
            </div>
            <div v-if="n.excerpt" class="snip" v-html="highlight(n.excerpt)" />
          </button>
        </template>
      </div>
      <div class="pal-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
        <span><kbd>↵</kbd> 打开</span>
        <span><kbd>esc</kbd> 关闭</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 16vh;
  background: color-mix(in srgb, var(--bg-side) 55%, transparent);
  backdrop-filter: blur(3px);
}

.pal {
  width: min(620px, calc(100vw - 32px));
  border-radius: calc(var(--radius-lg) + 2px);
  overflow: hidden;
  background: var(--surface);
  box-shadow: var(--shadow-pop);
  animation: pal-in 0.18s cubic-bezier(0.2, 0.7, 0.2, 1);
  font-family: var(--font-ui);
}

@keyframes pal-in {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.985);
  }
}

.pal-input {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 54px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  color: var(--text-3);
}

.pal-input input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 16px;
}

.pal-input input::placeholder {
  color: var(--text-3);
}

.pal-body {
  max-height: 372px;
  overflow: auto;
  padding: 6px;
}

.pal-label {
  padding: 8px 10px 4px;
  font-size: 12px;
  color: var(--text-3);
  letter-spacing: 0.08em;
}

.pal-item {
  display: block;
  width: 100%;
  text-align: left;
  padding: 9px 10px;
  border-radius: var(--radius);
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

.pal-item.is-sel {
  background: var(--sel);
}

.row {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.t {
  font-family: var(--font-title);
  font-size: 14.5px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.path {
  margin-left: auto;
  flex: none;
  font-size: 12px;
  color: var(--text-3);
}

.snip {
  margin-top: 2px;
  font-size: 13px;
  color: var(--text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pal-item :deep(mark) {
  background: var(--accent-soft);
  color: var(--accent);
  border-radius: 2px;
  padding: 0 1px;
}

.pal-empty {
  padding: 28px 10px;
  text-align: center;
  color: var(--text-3);
}

.pal-foot {
  display: flex;
  gap: 16px;
  padding: 9px 16px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--text-3);
}

.pal-foot kbd {
  margin-right: 3px;
}
</style>

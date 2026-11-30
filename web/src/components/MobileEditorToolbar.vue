<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { EditorActionId } from '@/editor/editorActions'

const props = defineProps<{
  disabled?: boolean
}>()

const emit = defineEmits<{
  action: [id: EditorActionId]
}>()

const bar = ref<HTMLElement | null>(null)
const bottomPx = ref(0)

type Tool = { id: EditorActionId; label: string; text?: string }

const pinned: Tool[] = [
  { id: 'undo', label: '撤销', text: '↶' },
  { id: 'redo', label: '重做', text: '↷' },
]

const tools: Tool[] = [
  { id: 'paragraph', label: '正文', text: '正' },
  { id: 'h1', label: '一级标题', text: 'H1' },
  { id: 'h2', label: '二级标题', text: 'H2' },
  { id: 'h3', label: '三级标题', text: 'H3' },
  { id: 'quote', label: '引用', text: '引' },
  { id: 'hr', label: '分割线', text: '线' },
  { id: 'bullet', label: '无序列表', text: '列' },
  { id: 'ordered', label: '有序列表', text: '1.' },
  { id: 'task', label: '任务列表', text: '待' },
  { id: 'bold', label: '粗体', text: 'B' },
  { id: 'italic', label: '斜体', text: 'I' },
  { id: 'strike', label: '删除线', text: 'S' },
  { id: 'inlineCode', label: '行内代码', text: '</>' },
  { id: 'link', label: '链接', text: '链' },
  { id: 'codeBlock', label: '代码块', text: '{ }' },
  { id: 'image', label: '图片', text: '图' },
  { id: 'table', label: '表格', text: '表' },
]

function syncViewport() {
  const vv = window.visualViewport
  if (!vv) {
    bottomPx.value = 0
    return
  }
  const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
  bottomPx.value = inset
  const h = bar.value?.offsetHeight ?? 48
  document.documentElement.style.setProperty('--yn-mobile-toolbar-h', `${h + inset}px`)
}

onMounted(() => {
  syncViewport()
  window.visualViewport?.addEventListener('resize', syncViewport)
  window.visualViewport?.addEventListener('scroll', syncViewport)
  window.addEventListener('resize', syncViewport)
})

onUnmounted(() => {
  window.visualViewport?.removeEventListener('resize', syncViewport)
  window.visualViewport?.removeEventListener('scroll', syncViewport)
  window.removeEventListener('resize', syncViewport)
  document.documentElement.style.removeProperty('--yn-mobile-toolbar-h')
})

function onTap(id: EditorActionId) {
  if (props.disabled) return
  emit('action', id)
}
</script>

<template>
  <div
    ref="bar"
    class="yn-mobile-toolbar"
    :style="{ bottom: `${bottomPx}px` }"
    role="toolbar"
    aria-label="编辑工具栏"
  >
    <div class="yn-mobile-toolbar-pin">
      <button
        v-for="t in pinned"
        :key="t.id"
        type="button"
        class="yn-mobile-tool"
        :title="t.label"
        :disabled="disabled"
        @mousedown.prevent
        @click="onTap(t.id)"
      >
        <span class="glyph">{{ t.text }}</span>
      </button>
    </div>
    <div class="yn-mobile-toolbar-scroll">
      <button
        v-for="(t, i) in tools"
        :key="t.id"
        type="button"
        class="yn-mobile-tool"
        :class="{ sep: i === 0 || i === 6 || i === 9 || i === 14 }"
        :title="t.label"
        :disabled="disabled"
        @mousedown.prevent
        @click="onTap(t.id)"
      >
        <span class="glyph" :class="{ letter: t.id === 'bold' || t.id === 'italic' || t.id === 'strike' }">
          {{ t.text }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.yn-mobile-toolbar {
  position: fixed;
  left: 0;
  right: 0;
  z-index: 40;
  display: flex;
  align-items: stretch;
  background: color-mix(in srgb, var(--bg) 92%, var(--text) 8%);
  border-top: 1px solid var(--border, #e5e7eb);
  backdrop-filter: blur(10px);
  padding: 4px 4px calc(4px + env(safe-area-inset-bottom, 0px));
}

.yn-mobile-toolbar-pin {
  flex: none;
  display: flex;
  gap: 2px;
  padding: 0 2px 0 4px;
  border-right: 1px solid var(--border, #e5e7eb);
  background: inherit;
}

.yn-mobile-toolbar-scroll {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 2px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  padding: 0 4px;
}

.yn-mobile-toolbar-scroll::-webkit-scrollbar {
  display: none;
}

.yn-mobile-tool {
  flex: none;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  font-size: 13px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.yn-mobile-tool.sep {
  margin-left: 6px;
  position: relative;
}

.yn-mobile-tool.sep::before {
  content: '';
  position: absolute;
  left: -4px;
  top: 10px;
  bottom: 10px;
  width: 1px;
  background: var(--border, #e5e7eb);
}

.yn-mobile-tool:active {
  background: color-mix(in srgb, var(--text) 8%, transparent);
}

.yn-mobile-tool:disabled {
  opacity: 0.4;
}

.glyph.letter {
  font-weight: 700;
  font-family: Georgia, 'Times New Roman', serif;
}
</style>

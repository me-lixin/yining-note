<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import UiIcon from '@/components/UiIcon.vue'
import { SHORTCUT_ROWS, formatShortcutKeys } from '@/editor/shortcuts'

const open = ref(false)
const root = ref<HTMLElement | null>(null)

function toggle() {
  open.value = !open.value
}

function onDoc(e: MouseEvent) {
  if (!open.value) return
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}

onMounted(() => {
  document.addEventListener('mousedown', onDoc)
  document.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  document.removeEventListener('mousedown', onDoc)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div ref="root" class="shortcut-wrap">
    <button
      type="button"
      class="icon-btn"
      title="快捷键"
      :class="{ 'is-on': open }"
      @click="toggle"
    >
      <UiIcon name="keyboard" />
    </button>
    <div v-show="open" class="pop shortcut-pop" role="dialog" aria-label="快捷键说明">
      <div class="shortcut-title">编辑快捷键</div>
      <ul class="shortcut-list">
        <li v-for="row in SHORTCUT_ROWS" :key="row.keys + row.label">
          <span class="lab">{{ row.label }}</span>
          <kbd>{{ formatShortcutKeys(row.keys) }}</kbd>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.shortcut-wrap {
  position: relative;
}

.shortcut-pop {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 50;
  width: min(320px, calc(100vw - 24px));
  max-height: min(70vh, 480px);
  overflow: auto;
  padding: 10px 0;
  background: var(--bg-elevated, var(--bg));
  border: 1px solid var(--border, #e5e7eb);
  border-radius: 10px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.12);
}

.shortcut-title {
  padding: 4px 14px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.shortcut-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.shortcut-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 14px;
  font-size: 13px;
}

.lab {
  color: var(--text);
}

kbd {
  flex: none;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--text) 6%, transparent);
  color: var(--text-2, var(--text));
  border: 1px solid var(--border, #e5e7eb);
}
</style>

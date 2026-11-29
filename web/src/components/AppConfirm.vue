<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { onConfirm } from '@/lib/confirm'

const open = ref(false)
const title = ref('')
const message = ref('')
const confirmLabel = ref('确定')
const cancelLabel = ref('取消')
const danger = ref(false)
let resolveFn: ((ok: boolean) => void) | null = null

function close(ok: boolean) {
  open.value = false
  const r = resolveFn
  resolveFn = null
  r?.(ok)
}

function onKey(e: KeyboardEvent) {
  if (!open.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    close(false)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    close(true)
  }
}

onMounted(() => {
  const off = onConfirm((state) => {
    if (!state) {
      open.value = false
      resolveFn = null
      return
    }
    title.value = state.title
    message.value = state.message
    confirmLabel.value = state.confirmLabel ?? '确定'
    cancelLabel.value = state.cancelLabel ?? '取消'
    danger.value = Boolean(state.danger)
    resolveFn = state.resolve
    open.value = true
  })
  window.addEventListener('keydown', onKey)
  onUnmounted(() => {
    off()
    window.removeEventListener('keydown', onKey)
  })
})
</script>

<template>
  <div v-if="open" class="confirm-root" role="presentation" @click.self="close(false)">
    <div class="confirm-card" role="dialog" aria-modal="true" :aria-label="title">
      <h3 class="confirm-title">{{ title }}</h3>
      <p class="confirm-msg">{{ message }}</p>
      <div class="confirm-actions">
        <button type="button" class="btn" @click="close(false)">{{ cancelLabel }}</button>
        <button
          type="button"
          class="btn"
          :class="danger ? 'danger' : 'primary'"
          @click="close(true)"
        >
          {{ confirmLabel }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.confirm-root {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 24px;
  background: color-mix(in srgb, var(--bg-side) 55%, transparent);
  backdrop-filter: blur(3px);
  animation: confirm-fade 0.15s ease;
}

.confirm-card {
  width: min(360px, calc(100vw - 32px));
  padding: 20px 20px 16px;
  border-radius: calc(var(--radius-lg) + 2px);
  background: var(--surface);
  box-shadow: var(--shadow-pop);
  border: 1px solid var(--line);
  font-family: var(--font-ui);
  animation: confirm-in 0.18s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.confirm-title {
  margin: 0 0 8px;
  font-family: var(--font-title);
  font-size: 16px;
  font-weight: var(--title-weight, 600);
  color: var(--text);
}

.confirm-msg {
  margin: 0 0 18px;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--text-2);
  text-wrap: pretty;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.confirm-actions .btn.danger {
  border-color: transparent;
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}

.confirm-actions .btn.danger:hover {
  opacity: 0.92;
  background: var(--accent);
}

@keyframes confirm-fade {
  from {
    opacity: 0;
  }
}

@keyframes confirm-in {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.98);
  }
}
</style>

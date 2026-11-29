<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { onToast, type ToastPayload } from '@/lib/toast'

const visible = ref(false)
const title = ref('')
const message = ref('')
let timer: ReturnType<typeof setTimeout> | null = null

function show(payload: ToastPayload | null) {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (!payload) {
    visible.value = false
    return
  }
  title.value = payload.title ?? ''
  message.value = payload.message
  visible.value = true
  timer = setTimeout(() => {
    visible.value = false
  }, payload.durationMs ?? 4200)
}

onMounted(() => {
  const off = onToast(show)
  onUnmounted(off)
})
</script>

<template>
  <div v-if="visible" class="toast" role="status">
    <strong v-if="title">{{ title }}</strong>
    <p>{{ message }}</p>
  </div>
</template>

<style scoped>
.toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  z-index: 50;
  transform: translateX(-50%);
  width: min(360px, calc(100vw - 32px));
  padding: 12px 16px;
  border-radius: calc(var(--radius-lg) + 2px);
  background: var(--surface);
  box-shadow: var(--shadow-pop);
  font-family: var(--font-ui);
  font-size: 13px;
  color: var(--text-2);
  animation: toast-in 0.18s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.toast strong {
  display: block;
  margin-bottom: 2px;
  font-size: 14px;
  color: var(--text);
}

.toast p {
  margin: 0;
}

@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(8px);
  }
}
</style>

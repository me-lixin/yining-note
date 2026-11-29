<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  absoluteShareUrl,
  disableShare,
  enableShare,
  getShare,
  type ShareState,
} from '@/api/share'
import { copyText } from '@/lib/clipboard'
import { showToast } from '@/lib/toast'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  noteId: string
}>()

const emit = defineEmits<{
  done: []
}>()

const loading = ref(true)
const busy = ref(false)
const state = ref<ShareState | null>(null)

onMounted(() => {
  void refresh()
})

async function refresh() {
  loading.value = true
  try {
    state.value = await getShare(props.noteId)
  } catch (e) {
    showToast({ title: '加载失败', message: e instanceof Error ? e.message : '无法读取分享状态' })
    emit('done')
  } finally {
    loading.value = false
  }
}

async function copyLink(path: string): Promise<boolean> {
  const url = absoluteShareUrl(path)
  const ok = await copyText(url)
  if (ok) {
    showToast({ message: '已复制到剪贴板' })
    return true
  }
  showToast({ title: '复制失败', message: '请长按上方链接手动复制' })
  return false
}

async function onEnable() {
  if (busy.value) return
  busy.value = true
  try {
    state.value = await enableShare(props.noteId)
    if (state.value.url && (await copyLink(state.value.url))) {
      emit('done')
    }
  } catch (e) {
    showToast({ title: '开启失败', message: e instanceof Error ? e.message : '开启分享失败' })
  } finally {
    busy.value = false
  }
}

async function onCopy() {
  if (!state.value?.url || busy.value) return
  busy.value = true
  try {
    if (await copyLink(state.value.url)) emit('done')
  } finally {
    busy.value = false
  }
}

async function onDisable() {
  if (busy.value) return
  busy.value = true
  try {
    state.value = await disableShare(props.noteId)
    showToast({ message: '已关闭分享' })
    emit('done')
  } catch (e) {
    showToast({ title: '关闭失败', message: e instanceof Error ? e.message : '关闭分享失败' })
  } finally {
    busy.value = false
  }
}

function displayUrl(path: string | null): string {
  if (!path) return ''
  return absoluteShareUrl(path)
}
</script>

<template>
  <div class="share-panel">
    <div v-if="loading" class="share-hint">加载中…</div>
    <template v-else-if="state && !state.enabled">
      <p class="share-hint">开启后，任何拿到链接的人都能阅读这篇笔记（实时同步最新内容）。</p>
      <button type="button" class="pop-item share-action" :disabled="busy" @click="onEnable">
        <UiIcon name="share" />
        开启并复制链接
      </button>
    </template>
    <template v-else-if="state?.enabled && state.url">
      <div class="share-url" :title="displayUrl(state.url)">{{ displayUrl(state.url) }}</div>
      <button type="button" class="pop-item share-action" :disabled="busy" @click="onCopy">
        <UiIcon name="copy" />
        复制链接
      </button>
      <button type="button" class="pop-item danger" :disabled="busy" @click="onDisable">
        <UiIcon name="eye-off" />
        关闭分享
      </button>
    </template>
  </div>
</template>

<style scoped>
.share-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px 0 2px;
  max-width: 280px;
}

.share-hint {
  margin: 0;
  padding: 6px 10px 8px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-3);
  text-wrap: pretty;
}

.share-url {
  margin: 2px 6px 6px;
  padding: 8px 10px;
  border-radius: var(--radius);
  background: var(--hover);
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-2);
  word-break: break-all;
  user-select: all;
}

.share-action {
  font-weight: 500;
}

.pop-item:disabled {
  opacity: 0.5;
  pointer-events: none;
}

.pop-item.danger {
  color: var(--danger, #c44);
}
</style>

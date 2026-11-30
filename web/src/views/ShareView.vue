<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ApiError } from '@/api/client'
import { getPublicShare, type PublicShare } from '@/api/share'
import NoteEditor from '@/components/NoteEditor.vue'
import { parseApiDate } from '@/lib/datetime'

const route = useRoute()
const token = computed(() => String(route.params.token ?? ''))

const loading = ref(true)
const error = ref('')
const data = ref<PublicShare | null>(null)

onMounted(() => {
  void load()
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await getPublicShare(token.value)
  } catch (e) {
    data.value = null
    if (e instanceof ApiError && e.status === 404) {
      error.value = '链接无效或已关闭'
    } else {
      error.value = e instanceof Error ? e.message : '加载失败'
    }
  } finally {
    loading.value = false
  }
}

function wordCount(text: string): number {
  return Array.from(text.replace(/\s+/g, '')).length
}

const meta = computed(() => {
  if (!data.value) return ''
  const d = parseApiDate(data.value.updated_at)
  if (Number.isNaN(d.getTime())) return `${wordCount(data.value.content)} 字`
  const stamp = `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${stamp} 更新 · ${wordCount(data.value.content)} 字`
})

async function rejectUpload(): Promise<string> {
  throw new Error('只读分享页不支持上传')
}
</script>

<template>
  <div class="share-page">
    <header class="share-bar">
      <span class="brand">肄宁笔记</span>
      <span class="bar-meta">只读分享</span>
    </header>

    <main class="share-main">
      <div v-if="loading" class="share-empty">加载中…</div>
      <div v-else-if="error" class="share-empty">
        <p class="big">{{ error }}</p>
      </div>
      <article v-else-if="data" class="doc">
        <h1 class="doc-title">{{ data.title.trim() || '无标题' }}</h1>
        <div class="doc-meta">{{ meta }}</div>
        <NoteEditor
          :key="token"
          :markdown="data.content"
          :readonly="true"
          :upload="rejectUpload"
        />
      </article>
    </main>
  </div>
</template>

<style scoped>
.share-page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
}

.share-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 0 20px;
  border-bottom: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 88%, transparent);
}

.brand {
  font-family: var(--font-title);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.bar-meta {
  font-size: 12px;
  color: var(--text-3);
}

.share-main {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.share-empty {
  display: grid;
  place-items: center;
  min-height: 60%;
  padding: 48px 20px;
  color: var(--text-3);
  text-align: center;
}

.share-empty .big {
  margin: 0;
  font-size: 16px;
  color: var(--text-2);
}

.doc {
  width: min(760px, 100%);
  margin: 0 auto;
  padding: 40px 24px 80px;
  box-sizing: border-box;
}

.doc-title {
  margin: 0 0 8px;
  font-family: var(--font-title);
  font-size: clamp(28px, 4vw, 36px);
  font-weight: 600;
  line-height: 1.25;
  text-wrap: pretty;
}

.doc-meta {
  margin-bottom: 28px;
  font-family: var(--font-meta);
  font-size: 13px;
  color: var(--text-3);
}
</style>

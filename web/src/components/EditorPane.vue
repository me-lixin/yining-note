<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import NoteEditor from '@/components/NoteEditor.vue'
import { useWorkspaceStore } from '@/stores/workspace'

const workspace = useWorkspaceStore()
const editorRef = ref<InstanceType<typeof NoteEditor> | null>(null)

const statusText = computed(() => {
  switch (workspace.saveStatus) {
    case 'saving':
      return '保存中'
    case 'unsaved':
      return '未保存'
    case 'saved':
      return '已保存'
    default:
      return '—'
  }
})

watch(
  () => workspace.reloadMarkdown,
  (md) => {
    if (md === null) return
    editorRef.value?.setMarkdown(md)
    workspace.clearReloadMarkdown()
  },
)

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    void workspace.flushSave()
  }
}

function onBeforeUnload() {
  void workspace.flushSave()
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('beforeunload', onBeforeUnload)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('beforeunload', onBeforeUnload)
})

async function onCreateNote() {
  try {
    await workspace.createNote()
  } catch (e) {
    window.alert(e instanceof Error ? e.message : '创建失败')
  }
}

/** Temporary until Task 10 adds compression + files.ts */
async function uploadFile(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch('/api/files', {
    method: 'POST',
    body: form,
    credentials: 'include',
  })
  if (!res.ok) {
    let message = '上传失败'
    try {
      const body = (await res.json()) as { message?: string }
      if (body.message) message = body.message
    } catch {
      // ignore
    }
    throw new Error(message)
  }
  const data = (await res.json()) as { url: string }
  return data.url
}

function onUserEdit() {
  const md = editorRef.value?.getMarkdown() ?? ''
  workspace.setContent(md)
}
</script>

<template>
  <main class="editor">
    <header class="ed-bar">
      <div class="crumb">{{ workspace.scopeLabel }}</div>
      <span class="sp" />
      <div class="ed-status">
        <span class="dot" :class="{ off: workspace.saveStatus !== 'saved' }" />
        {{ statusText }}
      </div>
      <button type="button" class="btn" @click="onCreateNote">新建笔记</button>
    </header>

    <div v-if="workspace.loadingNote" class="empty">加载中…</div>
    <div v-else-if="!workspace.currentNote" class="empty">
      <p>选择一篇笔记，或新建一篇</p>
      <button type="button" class="btn primary" @click="onCreateNote">新建笔记</button>
    </div>
    <div v-else class="ed-scroll">
      <article class="doc">
        <input
          class="doc-title"
          :value="workspace.currentNote.title"
          placeholder="无标题"
          @input="workspace.setTitle(($event.target as HTMLInputElement).value)"
        />
        <NoteEditor
          :key="workspace.currentNote.id"
          ref="editorRef"
          :markdown="workspace.currentNote.content"
          :readonly="false"
          :upload="uploadFile"
          @user-edit="onUserEdit"
        />
      </article>
    </div>
  </main>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  background: var(--bg);
}

.ed-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line-soft);
  flex: none;
}

.crumb {
  font-size: 13px;
  color: var(--text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sp {
  flex: 1;
}

.ed-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-meta);
  font-size: 12px;
  color: var(--text-3);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

.dot.off {
  background: var(--text-3);
}

.btn {
  padding: 6px 12px;
  border-radius: var(--radius);
  background: var(--hover);
  color: var(--text);
}

.btn.primary {
  background: var(--btn-bg);
  color: var(--btn-text);
}

.empty {
  flex: 1;
  display: grid;
  place-content: center;
  gap: 12px;
  justify-items: center;
  color: var(--text-3);
}

.ed-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.doc {
  max-width: var(--doc-width);
  margin: 0 auto;
  padding: 48px 48px 120px;
  box-sizing: border-box;
}

.doc-title {
  display: block;
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text);
  font-family: var(--font-title);
  font-size: 28px;
  font-weight: var(--title-weight);
  line-height: 1.3;
  margin-bottom: 16px;
  padding: 0;
}

.doc-title::placeholder {
  color: var(--text-3);
}
</style>

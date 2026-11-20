<script setup lang="ts">
import { useWorkspaceStore } from '@/stores/workspace'
import type { NoteListItem } from '@/api/notes'

const workspace = useWorkspaceStore()

function displayTitle(note: NoteListItem): string {
  const title = note.title.trim()
  if (title) return title
  const excerpt = note.excerpt.trim()
  if (excerpt) return excerpt.split('\n')[0]!.slice(0, 40)
  return '无标题'
}

function formatUpdated(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return `今天 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

async function onCreateNote() {
  try {
    await workspace.createNote()
  } catch (e) {
    window.alert(e instanceof Error ? e.message : '创建失败')
  }
}
</script>

<template>
  <section class="list">
    <header class="list-head">
      <div class="titles">
        <h2>{{ workspace.scopeLabel }}</h2>
        <span class="sub">{{ workspace.notes.length }} 篇</span>
      </div>
      <button type="button" class="icon-btn" title="新建笔记" @click="onCreateNote">+</button>
    </header>

    <p v-if="workspace.loadingNotes" class="hint">加载中…</p>
    <p v-else-if="!workspace.notes.length" class="hint empty">
      还没有笔记
      <button type="button" class="btn" @click="onCreateNote">新建笔记</button>
    </p>
    <ul v-else class="notes">
      <li v-for="note in workspace.notes" :key="note.id">
        <button
          type="button"
          class="note"
          :class="{ 'is-active': workspace.currentNote?.id === note.id }"
          @click="workspace.selectNote(note.id)"
        >
          <h3>{{ displayTitle(note) }}</h3>
          <p v-if="note.excerpt">{{ note.excerpt }}</p>
          <time>{{ formatUpdated(note.updated_at) }}</time>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.list {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  background: var(--bg-list);
  border-left: 1px solid var(--line);
  border-right: 1px solid var(--line);
}

.list-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 18px 12px 12px 18px;
}

.titles {
  min-width: 0;
  flex: 1;
}

.list-head h2 {
  margin: 0;
  font-family: var(--font-title);
  font-size: 16px;
  font-weight: var(--title-weight);
}

.sub {
  font-family: var(--font-meta);
  font-size: 12px;
  color: var(--text-3);
}

.icon-btn {
  width: 30px;
  height: 30px;
  display: inline-grid;
  place-items: center;
  border-radius: var(--radius);
  color: var(--text-2);
  margin-left: auto;
}

.icon-btn:hover {
  background: var(--hover);
  color: var(--text);
}

.hint {
  padding: 24px 18px;
  color: var(--text-3);
  font-size: 13px;
}

.hint.empty {
  display: grid;
  gap: 12px;
  justify-items: start;
}

.btn {
  padding: 6px 12px;
  border-radius: var(--radius);
  background: var(--btn-bg);
  color: var(--btn-text);
}

.notes {
  list-style: none;
  margin: 0;
  padding: 0 8px 16px;
  overflow: auto;
  flex: 1;
  min-height: 0;
}

.note {
  display: block;
  width: 100%;
  text-align: left;
  padding: 12px 10px;
  border-radius: var(--radius);
  color: var(--text);
}

.note:hover {
  background: var(--hover);
}

.note.is-active {
  background: var(--sel);
}

.note h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note p {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.note time {
  font-family: var(--font-meta);
  font-size: 11px;
  color: var(--text-3);
}
</style>

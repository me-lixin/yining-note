<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useWorkspaceStore } from '@/stores/workspace'
import { applyTheme, getStoredTheme, type ThemeId } from '@/theme'
import FolderTree from './FolderTree.vue'
import NoteList from './NoteList.vue'
import EditorPane from './EditorPane.vue'

const auth = useAuthStore()
const workspace = useWorkspaceStore()
const router = useRouter()
const theme = ref<ThemeId>(getStoredTheme())

const themes: { id: ThemeId; label: string }[] = [
  { id: 'paper', label: '纸墨' },
  { id: 'graphite', label: '石墨' },
  { id: 'celadon', label: '青瓷' },
]

onMounted(() => {
  void workspace.bootstrap()
})

function setTheme(id: ThemeId) {
  theme.value = id
  applyTheme(id)
}

async function onLogout() {
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <div class="app">
    <aside class="side">
      <div class="side-inner">
        <div class="brand">肄宁笔记<i /></div>

        <nav class="nav">
          <button
            type="button"
            class="nav-item"
            :class="{ 'is-active': workspace.scope === 'all' }"
            @click="workspace.selectScope('all')"
          >
            全部笔记
          </button>
          <button
            type="button"
            class="nav-item"
            :class="{ 'is-active': workspace.scope === 'unfiled' }"
            @click="workspace.selectScope('unfiled')"
          >
            未归类
          </button>
        </nav>

        <FolderTree />

        <div class="side-foot">
          <div class="themes">
            <button
              v-for="t in themes"
              :key="t.id"
              type="button"
              class="theme-btn"
              :class="{ active: theme === t.id }"
              @click="setTheme(t.id)"
            >
              {{ t.label }}
            </button>
          </div>
          <div class="user-row">
            <span class="user">{{ auth.user?.nickname || auth.user?.username }}</span>
            <button type="button" class="logout" @click="onLogout">退出</button>
          </div>
        </div>
      </div>
    </aside>

    <NoteList />
    <EditorPane />
  </div>
</template>

<style scoped>
.app {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 232px 304px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  height: 100%;
  overflow: hidden;
}

.side {
  min-width: 0;
  overflow: hidden;
  background: var(--bg-side);
}

.side-inner {
  width: 232px;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 18px 10px 12px;
  box-sizing: border-box;
}

.brand {
  padding: 2px 10px 16px;
  font-family: var(--font-title);
  font-size: 17px;
  font-weight: var(--title-weight);
  letter-spacing: 0.06em;
}

.brand i {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 6px;
  border-radius: 50%;
  background: var(--accent);
  vertical-align: middle;
}

.nav {
  display: grid;
  gap: 2px;
  margin-bottom: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius);
  color: var(--text-2);
  text-align: left;
}

.nav-item:hover {
  background: var(--hover);
  color: var(--text);
}

.nav-item.is-active {
  background: var(--sel);
  color: var(--text);
  font-weight: 500;
}

.side-foot {
  padding-top: 8px;
  border-top: 1px solid var(--line);
  display: grid;
  gap: 8px;
}

.themes {
  display: flex;
  gap: 4px;
  padding: 0 4px;
}

.theme-btn {
  flex: 1;
  height: 26px;
  font-size: 11px;
  border-radius: var(--radius);
  color: var(--text-3);
}

.theme-btn:hover,
.theme-btn.active {
  background: var(--sel);
  color: var(--text);
}

.user-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
}

.user {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--text-2);
}

.logout {
  font-size: 12px;
  color: var(--text-3);
}

.logout:hover {
  color: var(--accent);
}
</style>

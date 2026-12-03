<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useWorkspaceStore } from '@/stores/workspace'
import { applyTheme, getStoredTheme, type ThemeId } from '@/theme'
import { applyWritingStyle, getStoredWritingStyle } from '@/writingStyle'
import { listWritingStyles, type WritingStyleId } from '@/writingStyles/registry'
import { showToast } from '@/lib/toast'
import FolderTree from './FolderTree.vue'
import NoteList from './NoteList.vue'
import EditorPane from './EditorPane.vue'
import SearchPalette from './SearchPalette.vue'
import UiIcon from './UiIcon.vue'

const auth = useAuthStore()
const workspace = useWorkspaceStore()
const router = useRouter()
const theme = ref<ThemeId>(getStoredTheme())
const writingStyle = ref<WritingStyleId>(getStoredWritingStyle())
const writingStyles = listWritingStyles()
const sideCollapsed = ref(false)
const listCollapsed = ref(false)
const userMenuOpen = ref(false)
const searchOpen = ref(false)
const mobileNavOpen = ref(false)

const hasNote = computed(() => !!workspace.currentNote)
/** Both rails hidden — used by history panel to enter a temporary focus layout. */
const focusMode = computed(() => sideCollapsed.value && listCollapsed.value)

provide('shellFocus', {
  sideCollapsed,
  listCollapsed,
  focusMode,
  toggleSide: () => {
    sideCollapsed.value = !sideCollapsed.value
  },
  toggleList: () => {
    listCollapsed.value = !listCollapsed.value
  },
  /** Collapse both rails; returns previous state for restore. */
  enterFocus: () => {
    const prev = { side: sideCollapsed.value, list: listCollapsed.value }
    sideCollapsed.value = true
    listCollapsed.value = true
    return prev
  },
  exitFocus: (prev: { side: boolean; list: boolean }) => {
    sideCollapsed.value = prev.side
    listCollapsed.value = prev.list
  },
})

const themes: { id: ThemeId; label: string; swatch: string }[] = [
  { id: 'paper', label: '纸墨', swatch: 'linear-gradient(135deg,#FBF9F4 50%,#B5402A 50%)' },
  { id: 'graphite', label: '石墨', swatch: 'linear-gradient(135deg,#1B1B1A 50%,#E2A75C 50%)' },
  { id: 'celadon', label: '青瓷', swatch: 'linear-gradient(135deg,#FFFFFF 50%,#2E7C6A 50%)' },
]

const avatarLetter = computed(() => {
  const name = auth.user?.nickname || auth.user?.username || '?'
  return name.slice(0, 1).toUpperCase()
})

const displayName = computed(() => auth.user?.nickname || auth.user?.username || '')

onMounted(() => {
  void workspace.bootstrap()
  document.addEventListener('pointerdown', onDocPointer)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocPointer)
})

function onDocPointer(e: PointerEvent) {
  const t = e.target as HTMLElement | null
  if (!t?.closest('.user-wrap')) userMenuOpen.value = false
}

function setTheme(id: ThemeId) {
  theme.value = id
  applyTheme(id)
  userMenuOpen.value = false
}

function setWritingStyle(id: WritingStyleId) {
  writingStyle.value = id
  applyWritingStyle(id)
  userMenuOpen.value = false
}

async function onFabCreate() {
  try {
    await workspace.createNote()
  } catch (e) {
    showToast({ title: '创建失败', message: e instanceof Error ? e.message : '创建失败' })
  }
}

function onSearchClick() {
  searchOpen.value = true
}

function onExport() {
  userMenuOpen.value = false
  window.location.href = '/api/export'
}

const IMPORT_ACCEPT =
  '.md,.markdown,.mdx,.txt,.text,.csv,.json,.log,.html,.htm,.xml,.yaml,.yml,.toml,.ini,.conf,.css,.js,.ts,.py,.rs,.go,.java,.c,.cpp,.h,.sh'

const importInput = ref<HTMLInputElement | null>(null)
const importing = ref(false)

function onImportClick() {
  userMenuOpen.value = false
  if (workspace.inTrash) {
    showToast({ title: '无法导入', message: '请先离开回收站' })
    return
  }
  importInput.value?.click()
}

async function onImportFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const list = input.files ? Array.from(input.files) : []
  input.value = ''
  if (!list.length || importing.value) return
  importing.value = true
  try {
    const { ok, fail } = await workspace.importTextFiles(list)
    if (ok && !fail) {
      showToast({ title: '导入完成', message: `成功导入 ${ok} 篇笔记` })
    } else if (ok && fail) {
      showToast({ title: '部分成功', message: `成功 ${ok}，失败 ${fail}` })
    } else {
      showToast({ title: '导入失败', message: fail ? `共 ${fail} 个文件失败` : '没有可导入的文件' })
    }
  } catch (err) {
    showToast({ title: '导入失败', message: err instanceof Error ? err.message : '导入失败' })
  } finally {
    importing.value = false
  }
}

async function onLogout() {
  userMenuOpen.value = false
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <div
    class="app"
    :class="{
      'is-side-collapsed': sideCollapsed,
      'is-list-collapsed': listCollapsed,
      'is-focus': focusMode,
      'mobile-nav-open': mobileNavOpen,
      'has-note': hasNote,
    }"
  >
    <SearchPalette v-model:open="searchOpen" />
    <button
      type="button"
      class="mobile-menu icon-btn"
      title="菜单"
      @click="mobileNavOpen = !mobileNavOpen"
    >
      <UiIcon name="menu" />
    </button>
    <div v-if="mobileNavOpen" class="mobile-dim" @click="mobileNavOpen = false" />
    <aside class="side">
      <div class="side-inner">
        <div class="brand-row">
          <button
            type="button"
            class="mobile-close icon-btn"
            title="关闭菜单"
            @click="mobileNavOpen = false"
          >
            <UiIcon name="x" />
          </button>
          <div class="brand">肄宁笔记<i /></div>
        </div>

        <button type="button" class="search-btn" @click="onSearchClick">
          <UiIcon name="search" />
          <span>搜索</span>
          <kbd>⌘K</kbd>
        </button>

        <nav>
          <div class="nav-item is-disabled" title="仅显示总数，不可进入">
            <UiIcon name="list" />
            全部笔记
            <span class="count">{{ workspace.allCount }}</span>
          </div>
          <button
            type="button"
            class="nav-item"
            :class="{ 'is-active': workspace.scope === 'unfiled' }"
            @click="workspace.selectScope('unfiled'); mobileNavOpen = false"
          >
            <UiIcon name="file" />
            未归类
            <span class="count">{{ workspace.unfiledCount }}</span>
          </button>
        </nav>

        <FolderTree />

        <div class="side-foot">
          <button
            type="button"
            class="nav-item"
            :class="{ 'is-active': workspace.scope === 'trash' }"
            @click="workspace.selectScope('trash'); mobileNavOpen = false"
          >
            <UiIcon name="trash" />
            回收站
          </button>
          <div class="user-wrap">
            <button
              type="button"
              class="user"
              id="userBtn"
              @click="userMenuOpen = !userMenuOpen"
            >
              <span class="avatar">{{ avatarLetter }}</span>
              {{ displayName }}
            </button>
            <div v-show="userMenuOpen" class="pop user-menu" role="menu">
              <div class="pop-label">主题</div>
              <button
                v-for="t in themes"
                :key="t.id"
                type="button"
                class="pop-item"
                :class="{ on: theme === t.id }"
                @click="setTheme(t.id)"
              >
                <span class="swatch" :style="{ background: t.swatch }" />
                {{ t.label }}
              </button>
              <div class="pop-sep" />
              <div class="pop-label">书写样式</div>
              <button
                v-for="s in writingStyles"
                :key="s.id"
                type="button"
                class="pop-item"
                :class="{ on: writingStyle === s.id }"
                @click="setWritingStyle(s.id)"
              >
                {{ s.label }}
              </button>
              <div class="pop-sep" />
              <button type="button" class="pop-item" :disabled="importing" @click="onImportClick">
                <UiIcon name="file" />
                导入笔记
              </button>
              <button type="button" class="pop-item" @click="onExport">
                <UiIcon name="file" />
                导出全部笔记
              </button>
              <button type="button" class="pop-item" @click="onLogout">
                <UiIcon name="logout" />
                退出登录
              </button>
            </div>
            <input
              ref="importInput"
              class="import-input"
              type="file"
              multiple
              :accept="IMPORT_ACCEPT"
              @change="onImportFiles"
            />
          </div>
        </div>
      </div>
    </aside>

    <NoteList />
    <EditorPane />
    <button
      v-if="!workspace.inTrash"
      type="button"
      class="fab"
      title="新建笔记"
      @click="onFabCreate"
    >
      <UiIcon name="plus" />
    </button>
  </div>
</template>

<style scoped>
.app {
  display: grid;
  grid-template-columns: 232px 304px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  height: 100%;
  overflow: hidden;
  transition: grid-template-columns 0.3s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.app.is-side-collapsed {
  grid-template-columns: 0 304px minmax(0, 1fr);
}

.app.is-list-collapsed {
  grid-template-columns: 232px 0 minmax(0, 1fr);
}

.app.is-side-collapsed.is-list-collapsed,
.app.is-focus {
  grid-template-columns: 0 0 minmax(0, 1fr);
}

.side,
:deep(.list) {
  overflow: hidden;
  min-width: 0;
}

.side {
  position: relative;
  background: color-mix(in srgb, var(--bg-side) 92%, transparent);
}

.app.is-list-collapsed :deep(.list) {
  border-color: transparent;
}

.side-inner {
  width: 232px;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 18px 10px 12px;
  box-sizing: border-box;
}

.brand-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 0 16px;
  min-width: 0;
}

.mobile-close {
  display: none;
}

.brand {
  padding: 0 10px;
  min-width: 0;
  font-family: var(--font-title);
  font-size: 17px;
  font-weight: var(--title-weight);
  letter-spacing: 0.06em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

.nav-item {
  width: 100%;
  text-align: left;
  background: none;
  border: 0;
  font: inherit;
}

.side-foot {
  padding-top: 8px;
  border-top: 1px solid var(--line);
  position: relative;
}

.import-input {
  display: none;
}
.user-wrap {
  position: relative;
}

.user {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  color: var(--text-2);
  border-radius: var(--radius);
  transition: background 0.15s;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user:hover {
  background: var(--hover);
}

.avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--btn-bg);
  color: var(--btn-text);
  font-size: 11px;
  font-weight: 600;
  flex: none;
}

.user-menu {
  position: absolute;
  left: 10px;
  bottom: 54px;
  z-index: 6;
  width: 212px;
}

.mobile-menu,
.mobile-dim,
.fab {
  display: none;
}

@media (max-width: 767px) {
  .app {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
  }

  .app.is-focus,
  .app.is-side-collapsed,
  .app.is-list-collapsed,
  .app.is-side-collapsed.is-list-collapsed {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
  }

  /*
   * Fixed chrome (menu/fab/side drawer) still occupy grid auto-placement.
   * Pin everything to the single cell so list/editor can use the full 1fr height.
   */
  .mobile-menu,
  .mobile-dim,
  .side,
  .fab,
  .app :deep(.list),
  .app :deep(.editor) {
    grid-column: 1;
    grid-row: 1;
  }

  .side {
    display: none;
  }

  .app :deep(.list),
  .app :deep(.editor) {
    min-width: 0;
    min-height: 0;
    width: 100%;
    height: 100%;
  }

  /* List-first: show list when no note; editor when note selected */
  .app:not(.has-note) :deep(.editor) {
    display: none;
  }

  .app.has-note :deep(.list) {
    display: none;
  }

  .app:not(.has-note) .fab {
    display: grid;
    place-items: center;
    position: fixed;
    right: 18px;
    bottom: 22px;
    z-index: 16;
    width: 54px;
    height: 54px;
    border-radius: 50%;
    border: 0;
    background: var(--btn-bg);
    color: var(--btn-text);
    box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.45);
  }

  .fab :deep(.i) {
    width: 22px;
    height: 22px;
  }

  .mobile-menu {
    display: inline-grid;
    position: fixed;
    top: 10px;
    left: 10px;
    z-index: 20;
    width: 44px;
    height: 44px;
    background: var(--surface);
    border: 1px solid var(--line);
  }

  /* Floating burger only when drawer closed and list is showing */
  .app.has-note .mobile-menu,
  .app.mobile-nav-open .mobile-menu {
    display: none;
  }

  .app.mobile-nav-open .mobile-close {
    display: inline-grid;
    flex: none;
    width: 36px;
    height: 36px;
    margin-left: 2px;
  }

  .app.mobile-nav-open .brand {
    padding-left: 4px;
  }

  .app.mobile-nav-open .mobile-dim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 18;
    background: rgba(0, 0, 0, 0.34);
  }

  .app.mobile-nav-open .side {
    display: block;
    position: fixed;
    inset: 0 18% 0 0;
    z-index: 19;
    box-shadow: 8px 0 30px -10px rgba(0, 0, 0, 0.35);
  }

  .app.mobile-nav-open .side-inner {
    width: 100%;
  }

  .app:not(.has-note) :deep(.list .list-head) {
    padding-left: 56px;
  }

  /* Batch bar is a card; shift whole strip clear of floating menu */
  .app:not(.has-note) :deep(.list .batch-head) {
    margin-left: 56px;
  }
}
</style>

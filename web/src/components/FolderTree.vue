<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspaceStore } from '@/stores/workspace'
import type { Folder } from '@/api/folders'

const workspace = useWorkspaceStore()
const collapsed = ref<Set<string>>(new Set())

interface FlatRow {
  folder: Folder
  depth: number
  hasChildren: boolean
}

const rows = computed(() => {
  const byParent = new Map<string | null, Folder[]>()
  for (const f of workspace.folders) {
    const list = byParent.get(f.parent_id) ?? []
    list.push(f)
    byParent.set(f.parent_id, list)
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  }

  const out: FlatRow[] = []
  function walk(parentId: string | null, depth: number) {
    for (const folder of byParent.get(parentId) ?? []) {
      const children = byParent.get(folder.id) ?? []
      out.push({ folder, depth, hasChildren: children.length > 0 })
      if (children.length > 0 && !collapsed.value.has(folder.id)) {
        walk(folder.id, depth + 1)
      }
    }
  }
  walk(null, 0)
  return out
})

function toggle(id: string) {
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}

async function onCreateFolder() {
  const name = window.prompt('新建文件夹名称')
  if (!name?.trim()) return
  try {
    await workspace.createFolder(name)
  } catch (e) {
    window.alert(e instanceof Error ? e.message : '创建失败')
  }
}
</script>

<template>
  <div class="folder-block">
    <div class="nav-label">
      <span>文件夹</span>
      <button type="button" class="icon-btn sm" title="新建文件夹" @click="onCreateFolder">+</button>
    </div>
    <ul class="tree">
      <li v-for="row in rows" :key="row.folder.id">
        <button
          type="button"
          class="tree-row"
          :class="{ 'is-active': workspace.scope === row.folder.id }"
          :style="{ paddingLeft: `${10 + row.depth * 14}px` }"
          @click="workspace.selectScope(row.folder.id)"
        >
          <span
            v-if="row.hasChildren"
            class="chev"
            @click.stop="toggle(row.folder.id)"
          >{{ collapsed.has(row.folder.id) ? '▸' : '▾' }}</span>
          <span v-else class="gap" />
          <span class="name">{{ row.folder.name }}</span>
          <span class="count">{{ row.folder.note_count }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.folder-block {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.nav-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 10px 6px;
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
}

.icon-btn.sm {
  width: 22px;
  height: 22px;
}

.icon-btn:hover {
  background: var(--hover);
  color: var(--text);
}

.tree {
  list-style: none;
  margin: 0;
  padding: 0;
}

.tree-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius);
  color: var(--text-2);
  text-align: left;
}

.tree-row:hover {
  background: var(--hover);
  color: var(--text);
}

.tree-row.is-active {
  background: var(--sel);
  color: var(--text);
  font-weight: 500;
}

.chev,
.gap {
  width: 12px;
  flex: none;
  font-size: 10px;
  color: var(--text-3);
  text-align: center;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
}

.count {
  margin-left: auto;
  font-family: var(--font-meta);
  font-size: 12px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Folder } from '@/api/folders'
import { flattenFolderTree, folderIdsWithChildren } from '@/lib/folders'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  folders: Folder[]
}>()

const emit = defineEmits<{
  select: [folderId: string | null]
}>()

/** Parents start collapsed; user expands via chevron. */
const collapsed = ref<Set<string>>(new Set())

watch(
  () => props.folders,
  (folders) => {
    collapsed.value = new Set(folderIdsWithChildren(folders))
  },
  { immediate: true },
)

const rows = computed(() => flattenFolderTree(props.folders, collapsed.value))

function toggle(id: string, e: Event) {
  e.stopPropagation()
  e.preventDefault()
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}
</script>

<template>
  <div class="move-picker">
    <button type="button" class="pop-item folder-opt" @click="emit('select', null)">
      <span class="gap" />
      <UiIcon name="file" />
      <span class="folder-opt-name">未归类</span>
    </button>
    <button
      v-for="row in rows"
      :key="row.id"
      type="button"
      class="pop-item folder-opt"
      :title="row.name"
      :style="{ paddingLeft: `${10 + row.depth * 14}px` }"
      @click="emit('select', row.id)"
    >
      <span
        v-if="row.hasChildren"
        class="chev-hit"
        @click="toggle(row.id, $event)"
      >
        <UiIcon :name="collapsed.has(row.id) ? 'right' : 'down'" />
      </span>
      <span v-else class="gap" />
      <UiIcon name="folder" />
      <span class="folder-opt-name">{{ row.name }}</span>
    </button>
  </div>
</template>

<style scoped>
.move-picker {
  display: flex;
  flex-direction: column;
}

.folder-opt {
  min-width: 0;
  gap: 8px;
}

.folder-opt-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chev-hit {
  display: inline-grid;
  place-items: center;
  width: 12px;
  flex: none;
  color: var(--text-3);
}

.chev-hit :deep(.i) {
  width: 12px;
  height: 12px;
}

.gap {
  width: 12px;
  flex: none;
}

.folder-opt :deep(.i) {
  flex: none;
  color: var(--text-2);
}
</style>

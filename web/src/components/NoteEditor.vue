<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createMilkdown, type MilkdownEditor, type MilkdownUpload } from '@/editor/createMilkdown'
import type { EditorActionId } from '@/editor/editorActions'
import { isNarrowScreen } from '@/lib/narrow'

const props = defineProps<{
  markdown: string
  readonly: boolean
  upload: MilkdownUpload
}>()

const emit = defineEmits<{
  userEdit: []
}>()

const root = ref<HTMLElement | null>(null)
let editor: MilkdownEditor | null = null
let cancelled = false

onMounted(async () => {
  if (!root.value) return
  cancelled = false
  const created = await createMilkdown({
    root: root.value,
    upload: props.upload,
    defaultValue: props.markdown,
    compactChrome: isNarrowScreen(),
  })
  if (cancelled) {
    created.destroy()
    return
  }
  editor = created
  editor.setReadonly(props.readonly)
  editor.onUserEdit(() => emit('userEdit'))
})

watch(
  () => props.readonly,
  (value) => {
    editor?.setReadonly(value)
  },
)

onBeforeUnmount(() => {
  cancelled = true
  editor?.destroy()
  editor = null
})

function getMarkdown(): string {
  return editor?.getMarkdown() ?? props.markdown
}

function setMarkdown(md: string): void {
  editor?.setMarkdown(md)
}

async function runAction(id: EditorActionId): Promise<void> {
  await editor?.runAction(id)
}

function focus(): void {
  editor?.focus()
}

defineExpose({ getMarkdown, setMarkdown, runAction, focus })
</script>

<template>
  <div ref="root" class="note-editor" />
</template>

<style scoped>
.note-editor {
  min-height: 50vh;
  background: transparent;
  font-family: var(--font-doc);
  font-size: var(--doc-size);
  line-height: 1.85;
  color: var(--text);
}

.note-editor :deep(.milkdown),
.note-editor :deep(.ProseMirror) {
  outline: none;
  background: transparent;
}
</style>

<style>
.upload-preview img {
  max-width: 100%;
  opacity: 0.6;
  border-radius: 6px;
}

.upload-preview.is-failed img {
  outline: 2px solid #b4412f;
}

.upload-preview.is-failed::after {
  content: '上传失败';
  margin-left: 8px;
  font-size: 12px;
  color: #b4412f;
}
</style>

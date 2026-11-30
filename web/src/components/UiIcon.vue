<script setup lang="ts">
defineProps<{
  name:
    | 'search'
    | 'plus'
    | 'right'
    | 'down'
    | 'folder'
    | 'file'
    | 'list'
    | 'panel'
    | 'more'
    | 'eye'
    | 'eye-off'
    | 'trash'
    | 'clock'
    | 'x'
    | 'left'
    | 'copy'
    | 'menu'
    | 'share'
    | 'pencil'
    | 'logout'
    | 'undo'
    | 'redo'
    | 'keyboard'
}>()
</script>

<template>
  <svg class="i" aria-hidden="true">
    <use :href="`#i-${name}`" />
  </svg>
</template>

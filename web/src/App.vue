<script setup lang="ts">
import { RouterView } from 'vue-router'
import IconSprite from './components/IconSprite.vue'
import AppToast from './components/AppToast.vue'
import AppConfirm from './components/AppConfirm.vue'
import ImageViewer from './components/ImageViewer.vue'
</script>

<template>
  <div class="root">
    <IconSprite />
    <RouterView />
    <AppToast />
    <AppConfirm />
    <ImageViewer />
  </div>
</template>

<style scoped>
.root {
  height: 100%;
  overflow: hidden;
}
</style>

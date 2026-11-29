<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { closeImageViewer, onImageViewer, type ImageViewerState } from '@/lib/imageViewer'
import UiIcon from './UiIcon.vue'

const open = ref(false)
const state = ref<ImageViewerState | null>(null)
const scale = ref(1)
const natural = ref({ w: 0, h: 0 })

const src = computed(() => state.value?.src ?? '')
const caption = computed(() => state.value?.caption ?? '')
const canPrev = computed(() => (state.value?.sources.length ?? 0) > 1)
const canNext = computed(() => canPrev.value)
const counter = computed(() => {
  const s = state.value
  if (!s || s.sources.length < 2) return ''
  return `${s.index + 1} / ${s.sources.length}`
})

const imgStyle = computed(() => {
  const { w, h } = natural.value
  if (!w || !h) {
    return { maxWidth: '100%', height: 'auto' }
  }
  // Fit-to-viewport at 100%, then scale; overflow scrolls when taller/wider than screen.
  const padX = 128
  const padY = 160
  const fit = Math.min(1, (window.innerWidth - padX) / w, (window.innerHeight - padY) / h)
  const baseW = Math.max(1, Math.round(w * fit))
  return {
    width: `${Math.round(baseW * scale.value)}px`,
    height: 'auto',
    maxWidth: 'none',
    maxHeight: 'none',
  }
})

function resetZoom() {
  scale.value = 1
}

function zoomIn() {
  scale.value = Math.min(4, Number((scale.value + 0.25).toFixed(2)))
}

function zoomOut() {
  scale.value = Math.max(0.5, Number((scale.value - 0.25).toFixed(2)))
}

function go(delta: number) {
  const s = state.value
  if (!s || s.sources.length < 2) return
  const next = (s.index + delta + s.sources.length) % s.sources.length
  state.value = {
    ...s,
    index: next,
    src: s.sources[next]!,
    caption: '',
  }
  natural.value = { w: 0, h: 0 }
  resetZoom()
}

function onImgLoad(e: Event) {
  const img = e.target as HTMLImageElement
  natural.value = { w: img.naturalWidth, h: img.naturalHeight }
}

function onKey(e: KeyboardEvent) {
  if (!open.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeImageViewer()
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    go(-1)
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    go(1)
  } else if (e.key === '+' || e.key === '=') {
    e.preventDefault()
    zoomIn()
  } else if (e.key === '-') {
    e.preventDefault()
    zoomOut()
  } else if (e.key === '0') {
    e.preventDefault()
    resetZoom()
  }
}

function onWheel(e: WheelEvent) {
  if (!open.value) return
  if (!(e.metaKey || e.ctrlKey)) return
  e.preventDefault()
  if (e.deltaY < 0) zoomIn()
  else zoomOut()
}

watch(src, () => {
  natural.value = { w: 0, h: 0 }
})

onMounted(() => {
  const off = onImageViewer((next) => {
    if (!next) {
      open.value = false
      state.value = null
      natural.value = { w: 0, h: 0 }
      resetZoom()
      return
    }
    state.value = next
    open.value = true
    natural.value = { w: 0, h: 0 }
    resetZoom()
  })
  window.addEventListener('keydown', onKey)
  window.addEventListener('wheel', onWheel, { passive: false })
  onUnmounted(() => {
    off()
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('wheel', onWheel)
  })
})
</script>

<template>
  <div
    v-if="open"
    class="viewer"
    @click.self="closeImageViewer()"
  >
    <button type="button" class="icon-btn viewer-close" title="关闭" @click="closeImageViewer()">
      <UiIcon name="x" />
    </button>

    <button
      v-if="canPrev"
      type="button"
      class="icon-btn viewer-nav prev"
      title="上一张"
      @click="go(-1)"
    >
      <UiIcon name="left" />
    </button>
    <button
      v-if="canNext"
      type="button"
      class="icon-btn viewer-nav next"
      title="下一张"
      @click="go(1)"
    >
      <UiIcon name="right" />
    </button>

    <div class="viewer-scroll" @click.self="closeImageViewer()">
      <figure class="viewer-fig" @click.stop>
        <img :src="src" alt="" :style="imgStyle" @load="onImgLoad" />
        <figcaption v-if="caption">{{ caption }}</figcaption>
      </figure>
    </div>

    <div class="viewer-bar" @click.stop>
      <button type="button" class="icon-btn" title="缩小" @click="zoomOut">−</button>
      <button type="button" class="zoom-label" title="重置" @click="resetZoom">
        {{ Math.round(scale * 100) }}%
      </button>
      <button type="button" class="icon-btn" title="放大" @click="zoomIn">+</button>
      <span v-if="counter" class="counter">{{ counter }}</span>
    </div>

    <div class="viewer-hint">
      <kbd>esc</kbd> 关闭 · <kbd>←</kbd><kbd>→</kbd> 切换 · <kbd>⌘</kbd>+滚轮缩放
    </div>
  </div>
</template>

<style scoped>
.viewer {
  position: fixed;
  inset: 0;
  z-index: 45;
  background: rgba(8, 8, 8, 0.92);
  backdrop-filter: blur(2px);
}

.viewer-scroll {
  position: absolute;
  inset: 0;
  overflow: auto;
  padding: 56px 64px 88px;
  box-sizing: border-box;
  display: grid;
  place-items: center;
}

.viewer-fig {
  margin: 0;
  width: max-content;
  max-width: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: default;
  animation: viewer-in 0.2s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.viewer-fig img {
  display: block;
  border-radius: 4px;
  box-shadow: 0 20px 60px -16px rgba(0, 0, 0, 0.65);
  transition: width 0.15s ease;
}

.viewer-fig figcaption {
  margin-top: 14px;
  max-width: min(720px, 90vw);
  text-align: center;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.72);
}

.viewer-close {
  position: absolute;
  top: 14px;
  right: 16px;
  z-index: 2;
  width: 36px;
  height: 36px;
  color: rgba(255, 255, 255, 0.85);
}

.viewer-close:hover,
.viewer-nav:hover,
.viewer-bar .icon-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
}

.viewer-nav {
  position: absolute;
  top: 50%;
  z-index: 2;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  color: rgba(255, 255, 255, 0.85);
}

.viewer-nav.prev {
  left: 16px;
}

.viewer-nav.next {
  right: 16px;
}

.viewer-bar {
  position: absolute;
  left: 50%;
  bottom: 48px;
  z-index: 2;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.45);
  color: rgba(255, 255, 255, 0.9);
}

.viewer-bar .icon-btn {
  width: 32px;
  height: 32px;
  color: inherit;
  font-size: 18px;
  line-height: 1;
}

.zoom-label {
  min-width: 52px;
  height: 32px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.counter {
  margin-left: 8px;
  padding-left: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.2);
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
  font-variant-numeric: tabular-nums;
}

.viewer-hint {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 14px;
  z-index: 2;
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.45);
  pointer-events: none;
}

.viewer-hint kbd {
  border-color: rgba(255, 255, 255, 0.25);
  background: transparent;
  color: rgba(255, 255, 255, 0.6);
}

@keyframes viewer-in {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.985);
  }
}
</style>

import { onMounted, onUnmounted, ref, type Ref } from 'vue'

const QUERY = '(max-width: 767px)'

export function isNarrowScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches
}

export function useNarrowScreen(): Ref<boolean> {
  const narrow = ref(isNarrowScreen())
  let mql: MediaQueryList | null = null
  function onChange() {
    narrow.value = isNarrowScreen()
  }
  onMounted(() => {
    mql = window.matchMedia(QUERY)
    narrow.value = mql.matches
    mql.addEventListener('change', onChange)
  })
  onUnmounted(() => {
    mql?.removeEventListener('change', onChange)
  })
  return narrow
}

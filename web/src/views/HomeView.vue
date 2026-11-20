<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

async function onLogout() {
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <div class="home">
    <p>已登录{{ auth.user ? ` · ${auth.user.nickname || auth.user.username}` : '' }}</p>
    <button type="button" class="logout" @click="onLogout">退出登录</button>
  </div>
</template>

<style scoped>
.home {
  min-height: 100%;
  display: grid;
  place-content: center;
  gap: 16px;
  text-align: center;
}

.logout {
  justify-self: center;
  padding: 8px 14px;
  border-radius: var(--radius);
  background: var(--btn-bg);
  color: var(--btn-text);
}
</style>

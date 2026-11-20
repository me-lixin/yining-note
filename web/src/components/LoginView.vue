<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/api/client'
import { applyTheme, getStoredTheme, type ThemeId } from '@/theme'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const username = ref('')
const password = ref('')
const showPassword = ref(false)
const loading = ref(false)
const error = ref('')
const theme = ref<ThemeId>(getStoredTheme())

const themes: { id: ThemeId; label: string }[] = [
  { id: 'paper', label: '纸墨' },
  { id: 'graphite', label: '石墨' },
  { id: 'celadon', label: '青瓷' },
]

function setTheme(id: ThemeId) {
  theme.value = id
  applyTheme(id)
}

async function onSubmit() {
  error.value = ''
  loading.value = true
  try {
    await auth.login(username.value.trim(), password.value)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect || '/')
  } catch (e) {
    if (e instanceof ApiError) {
      error.value = e.message
    } else {
      error.value = '登录失败'
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <form class="login-card" @submit.prevent="onSubmit">
      <h1 class="brand">肄宁笔记</h1>
      <p class="hint">登录后继续写作</p>

      <label class="field">
        <span>用户名</span>
        <input v-model="username" name="username" autocomplete="username" required autofocus />
      </label>

      <label class="field">
        <span>密码</span>
        <div class="password-row">
          <input
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            name="password"
            autocomplete="current-password"
            required
          />
          <button type="button" class="toggle" @click="showPassword = !showPassword">
            {{ showPassword ? '隐藏' : '显示' }}
          </button>
        </div>
      </label>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <button type="submit" class="submit" :disabled="loading">
        {{ loading ? '登录中…' : '登录' }}
      </button>

      <div class="themes" aria-label="主题">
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
    </form>
  </div>
</template>

<style scoped>
.login-page {
  min-height: 100%;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bg);
}

.login-card {
  width: min(100%, 360px);
  padding: 32px 28px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-pop);
}

.brand {
  margin: 0;
  font-family: var(--font-title);
  font-weight: var(--title-weight);
  font-size: 28px;
  letter-spacing: 0.04em;
}

.hint {
  margin: 8px 0 24px;
  color: var(--text-2);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
  color: var(--text-2);
  font-size: 13px;
}

.field input {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--text);
  font: inherit;
}

.password-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.password-row input {
  flex: 1;
}

.toggle {
  flex: none;
  padding: 8px 10px;
  color: var(--text-2);
  border-radius: var(--radius);
}

.toggle:hover {
  background: var(--hover);
}

.error {
  margin: 0 0 12px;
  color: var(--accent);
  font-size: 13px;
}

.submit {
  width: 100%;
  margin-top: 4px;
  padding: 11px 14px;
  border-radius: var(--radius);
  background: var(--btn-bg);
  color: var(--btn-text);
  font-weight: 600;
}

.submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.themes {
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-top: 20px;
}

.theme-btn {
  padding: 6px 10px;
  border-radius: var(--radius);
  color: var(--text-2);
  border: 1px solid transparent;
}

.theme-btn:hover {
  background: var(--hover);
}

.theme-btn.active {
  color: var(--text);
  border-color: var(--line);
  background: var(--sel);
}
</style>

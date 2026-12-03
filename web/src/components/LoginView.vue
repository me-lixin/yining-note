<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/api/client'
import UiIcon from '@/components/UiIcon.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const username = ref('guest')
const password = ref('guest123')
const showPassword = ref(false)
const loading = ref(false)
const error = ref('')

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
  <div class="stage-login">
    <form class="login" @submit.prevent="onSubmit">
      <h1>肄宁笔记</h1>
      <p>登录后继续写作</p>

      <label class="field">
        <span>用户名</span>
        <input v-model="username" name="username" autocomplete="username" required autofocus />
      </label>

      <label class="field">
        <span>密码</span>
        <div class="pw">
          <input
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            name="password"
            autocomplete="current-password"
            required
          />
          <button
            type="button"
            class="icon-btn pw-toggle"
            :title="showPassword ? '隐藏密码' : '显示密码'"
            @click="showPassword = !showPassword"
          >
            <UiIcon :name="showPassword ? 'eye-off' : 'eye'" />
          </button>
        </div>
      </label>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <button type="submit" class="btn-primary" :disabled="loading">
        {{ loading ? '登录中…' : '登录' }}
      </button>
      <small>暂未开放注册</small>
    </form>
  </div>
</template>

<style scoped>
.stage-login {
  height: 100%;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--bg) 94%, transparent);
}

.login {
  width: 320px;
  margin-top: -6vh;
}

.login h1 {
  margin: 0 0 6px;
  font-family: var(--font-title);
  font-size: 34px;
  font-weight: var(--title-weight);
  letter-spacing: 0.06em;
}

.login > p {
  margin: 0 0 36px;
  color: var(--text-2);
}

.field {
  display: block;
  margin-bottom: 16px;
}

.field span {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--text-2);
}

.field input {
  width: 100%;
  height: 44px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 15px;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.field input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.pw {
  position: relative;
}

.pw input {
  padding-right: 46px;
}

.pw-toggle {
  position: absolute;
  right: 7px;
  top: 7px;
}

.error {
  margin: 0 0 8px;
  color: var(--accent);
  font-size: 13px;
}

.login small {
  display: block;
  margin-top: 18px;
  text-align: center;
  font-size: 12px;
  color: var(--text-3);
}
</style>

import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as authApi from '@/api/auth'
import type { User } from '@/api/auth'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const ready = ref(false)

  async function fetchMe(): Promise<boolean> {
    try {
      user.value = await authApi.me()
      return true
    } catch {
      user.value = null
      return false
    } finally {
      ready.value = true
    }
  }

  async function login(username: string, password: string): Promise<void> {
    await authApi.login(username, password)
    user.value = await authApi.me()
    ready.value = true
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } finally {
      user.value = null
    }
  }

  return { user, ready, fetchMe, login, logout }
})

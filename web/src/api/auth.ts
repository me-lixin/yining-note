import { api } from './client'

export interface User {
  id: string
  username: string
  nickname: string
}

export function login(username: string, password: string): Promise<void> {
  return api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function logout(): Promise<void> {
  return api('/api/auth/logout', { method: 'POST' })
}

export function me(): Promise<User> {
  return api<User>('/api/auth/me')
}

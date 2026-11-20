import { ApiError } from './client'
import { ImageTooLargeError, compressImage } from '@/lib/compressImage'

export { ImageTooLargeError }

const MAX_CONCURRENT = 3

let active = 0
const waitQueue: Array<() => void> = []

async function withConcurrencyLimit<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => {
      waitQueue.push(resolve)
    })
  }
  active += 1
  try {
    return await fn()
  } finally {
    active -= 1
    waitQueue.shift()?.()
  }
}

export async function uploadImage(file: File): Promise<string> {
  return withConcurrencyLimit(async () => {
    const prepared = await compressImage(file)
    const form = new FormData()
    form.append('file', prepared)

    const res = await fetch('/api/files', {
      method: 'POST',
      body: form,
      credentials: 'include',
    })

    if (!res.ok) {
      let code = 'error'
      let message = res.statusText || '上传失败'
      try {
        const body = (await res.json()) as { code?: string; message?: string }
        if (body.code) code = body.code
        if (body.message) message = body.message
      } catch {
        // non-JSON
      }
      throw new ApiError(res.status, code, message)
    }

    const data = (await res.json()) as { url: string }
    return data.url
  })
}

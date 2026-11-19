import { randomBytes } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { defineConfig, type Connect, type Plugin } from 'vite'

const UPLOAD_DIR = join(import.meta.dirname, '.uploads')
const UPLOAD_DELAY_MS = 1500
const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

/** 模拟图片上传，只给原型用：POST /api/files 延迟 1.5 秒后返回地址，带 ?fail=1 时返回 500。 */
function mockUpload(): Plugin {
  const install = (middlewares: Connect.Server) => {
    middlewares.use('/api/files', (req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        setTimeout(() => {
          res.setHeader('Content-Type', 'application/json')
          const extension = EXTENSIONS[req.headers['content-type'] ?? '']
          if (req.url?.includes('fail=1') || req.method !== 'POST' || !extension) {
            res.statusCode = req.url?.includes('fail=1') ? 500 : 400
            res.end(JSON.stringify({ code: 'upload_failed', message: '上传失败' }))
            return
          }
          mkdirSync(UPLOAD_DIR, { recursive: true })
          const name = `${randomBytes(16).toString('hex')}.${extension}`
          writeFileSync(join(UPLOAD_DIR, name), Buffer.concat(chunks))
          res.end(JSON.stringify({ url: `/files/${name}` }))
        }, UPLOAD_DELAY_MS)
      })
    })
    middlewares.use('/files', (req: IncomingMessage, res: ServerResponse) => {
      const name = (req.url ?? '').replace(/[^a-z0-9.]/g, '')
      const file = join(UPLOAD_DIR, name)
      if (!name || !existsSync(file)) {
        res.statusCode = 404
        res.end()
        return
      }
      createReadStream(file).pipe(res)
    })
  }
  return {
    name: 'mock-upload',
    configureServer: (server) => install(server.middlewares),
    configurePreviewServer: (server) => install(server.middlewares),
  }
}

export default defineConfig({
  plugins: [mockUpload()],
  // Milkdown 的界面组件基于 Vue，这三个开关不设置会在控制台告警
  define: {
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
  build: {
    rollupOptions: {
      input: ['index.html', 'plain.html', 'milkdown.html', 'tiptap.html'].filter((file) => existsSync(file)),
    },
  },
})

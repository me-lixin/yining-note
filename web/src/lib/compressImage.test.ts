import { describe, expect, it, vi } from 'vitest'
import {
  COMPRESS_THRESHOLD,
  ImageTooLargeError,
  MAX_BYTES,
  compressImage,
  scaleToLongEdge,
} from './compressImage'

/** Minimal 1×1 PNG */
const PNG_1X1 = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xff, 0xff, 0x3f,
  0x00, 0x05, 0xfe, 0x02, 0xfe, 0xdc, 0xcc, 0x59, 0xe7, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
])

function pngFile(name = 'shot.png', size?: number): File {
  if (size === undefined) {
    return new File([PNG_1X1], name, { type: 'image/png' })
  }
  const buf = new Uint8Array(size)
  buf.set(PNG_1X1.subarray(0, Math.min(PNG_1X1.length, size)))
  return new File([buf], name, { type: 'image/png' })
}

describe('scaleToLongEdge', () => {
  it('keeps dimensions under the limit', () => {
    expect(scaleToLongEdge(800, 600)).toEqual({ width: 800, height: 600 })
  })

  it('scales so the long edge is 2560', () => {
    expect(scaleToLongEdge(4000, 3000)).toEqual({ width: 2560, height: 1920 })
    expect(scaleToLongEdge(3000, 4000)).toEqual({ width: 1920, height: 2560 })
  })
})

describe('compressImage', () => {
  it('returns small PNG unchanged', async () => {
    const file = pngFile()
    const out = await compressImage(file)
    expect(out).toBe(file)
  })

  it('does not re-encode GIF', async () => {
    const encode = vi.fn()
    const file = new File([new Uint8Array(COMPRESS_THRESHOLD + 1)], 'a.gif', {
      type: 'image/gif',
    })
    const out = await compressImage(file, encode)
    expect(out).toBe(file)
    expect(encode).not.toHaveBeenCalled()
  })

  it('rejects GIF over 10MB', async () => {
    const file = new File([new Uint8Array(MAX_BYTES + 1)], 'big.gif', { type: 'image/gif' })
    await expect(compressImage(file)).rejects.toBeInstanceOf(ImageTooLargeError)
  })

  it('encodes large non-GIF to WebP when smaller', async () => {
    const file = pngFile('photo.png', COMPRESS_THRESHOLD + 10)
    const small = new Blob([new Uint8Array(100)], { type: 'image/webp' })
    const out = await compressImage(file, async () => small)
    expect(out).not.toBe(file)
    expect(out.type).toBe('image/webp')
    expect(out.name).toBe('photo.webp')
    expect(out.size).toBe(100)
  })

  it('keeps original when WebP is larger', async () => {
    const file = pngFile('photo.png', COMPRESS_THRESHOLD + 10)
    const bigger = new Blob([new Uint8Array(file.size + 50)], { type: 'image/webp' })
    const out = await compressImage(file, async () => bigger)
    expect(out).toBe(file)
  })

  it('rejects when result still exceeds 10MB', async () => {
    const oversized = new File([new Uint8Array(MAX_BYTES + 1)], 'huge.png', {
      type: 'image/png',
    })
    const largerStill = new Blob([new Uint8Array(MAX_BYTES + 2)], { type: 'image/webp' })
    await expect(compressImage(oversized, async () => largerStill)).rejects.toBeInstanceOf(
      ImageTooLargeError,
    )
  })
})

export const COMPRESS_THRESHOLD = 500 * 1024
export const MAX_BYTES = 10 * 1024 * 1024
export const MAX_LONG_EDGE = 2560
export const WEBP_QUALITY = 0.9

export class ImageTooLargeError extends Error {
  constructor(message = '图片过大，压缩后超过 10MB') {
    super(message)
    this.name = 'ImageTooLargeError'
  }
}

export type EncodeWebP = (file: File) => Promise<Blob>

export function scaleToLongEdge(
  width: number,
  height: number,
  maxLong = MAX_LONG_EDGE,
): { width: number; height: number } {
  const long = Math.max(width, height)
  if (long <= maxLong) return { width, height }
  const scale = maxLong / long
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function isGif(file: File): boolean {
  return file.type === 'image/gif' || /\.gif$/i.test(file.name)
}

function webpName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '')
  return `${base || 'image'}.webp`
}

async function encodeToWebP(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const { width, height } = scaleToLongEdge(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法压缩图片')
    ctx.drawImage(bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY),
    )
    if (!blob) throw new Error('无法压缩图片')
    return blob
  } finally {
    bitmap.close()
  }
}

export async function compressImage(
  file: File,
  encode: EncodeWebP = encodeToWebP,
): Promise<File> {
  if (isGif(file)) {
    if (file.size > MAX_BYTES) throw new ImageTooLargeError()
    return file
  }

  if (file.size <= COMPRESS_THRESHOLD) {
    if (file.size > MAX_BYTES) throw new ImageTooLargeError()
    return file
  }

  const compressed = await encode(file)
  const chosen =
    compressed.size < file.size
      ? new File([compressed], webpName(file.name), {
          type: 'image/webp',
          lastModified: file.lastModified,
        })
      : file

  if (chosen.size > MAX_BYTES) throw new ImageTooLargeError()
  return chosen
}

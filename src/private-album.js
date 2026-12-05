const encoder = new TextEncoder()
const decoder = new TextDecoder()
export const albumIdPattern = /^[a-f0-9]{32}$/
export const imageIdPattern = /^[0-9]{2,3}$/

export function albumFilePath(id, file) {
  return 'albums/' + id + '/' + file
}

export function albumFileContext(id, file) {
  return encoder.encode('aurora-noel/v1/' + albumFilePath(id, file))
}

export function albumLink(hash) {
  const code = new URLSearchParams(hash.slice(1)).get('album')
  if (code === null) return null
  const parts = code.split('.')
  if (parts.length !== 2 || !albumIdPattern.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) {
    return { invalid: true }
  }
  return { id: parts[0], key: parts[1] }
}

async function readFile(id, file, key, signal) {
  const url = new URL(albumFilePath(id, file), document.baseURI)
  const response = await fetch(url, { signal, referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error('相册文件不可用')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length < 29) throw new Error('相册文件不完整')
  return crypto.subtle.decrypt({
    name: 'AES-GCM',
    iv: bytes.subarray(0, 12),
    additionalData: albumFileContext(id, file),
  }, key, bytes.subarray(12))
}

export async function openAlbum(link, signal) {
  if (link.invalid || !globalThis.crypto?.subtle) throw new Error('相册链接无法解锁')
  const binary = atob(link.key.replace(/-/g, '+').replace(/_/g, '/') + '=')
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['decrypt'])
  const manifest = await readFile(link.id, 'index.bin', key, signal)
  const records = JSON.parse(decoder.decode(manifest))
  if (!Array.isArray(records) || records.length < 1 || records.length > 999 ||
      records.some(record => !record || typeof record.id !== 'string' || !imageIdPattern.test(record.id) ||
        typeof record.thumbnail !== 'string' || !record.thumbnail.startsWith('data:image/jpeg;base64,')) ||
      new Set(records.map(record => record.id)).size !== records.length) {
    throw new Error('相册格式无法读取')
  }
  return records.map(({ id, thumbnail }, index) => ({
    id: 'sealed-' + id,
    name: '照片 ' + (index + 1),
    url: thumbnail,
    thumbnail,
    async loadPhoto(signal) {
      const content = await readFile(link.id, id + '.bin', key, signal)
      return new Blob([content], { type: 'image/jpeg' })
    },
  }))
}

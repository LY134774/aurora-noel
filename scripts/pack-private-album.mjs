import { randomBytes, webcrypto } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { albumFileContext, albumFilePath, imageIdPattern } from '../src/private-album.js'

const [source, output] = process.argv.slice(2)
if (!source || !output) throw new Error('用法：node scripts/pack-private-album.mjs 照片目录 新建输出目录')

const sourceDir = resolve(source)
const outputDir = resolve(output)
const entries = await readdir(sourceDir, { withFileTypes: true })
const filenames = entries.filter(file =>
  file.isFile() && file.name.endsWith('.jpg') && imageIdPattern.test(file.name.slice(0, -4)),
).map(file => file.name).sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
if (!filenames.length) throw new Error('找不到带编号的压缩照片')

const id = randomBytes(16).toString('hex')
const rawKey = randomBytes(32)
const key = await webcrypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt'])
const uploadDir = join(outputDir, 'upload')
await mkdir(outputDir)
await mkdir(join(uploadDir, albumFilePath(id, '')), { recursive: true })

async function seal(file, data) {
  const iv = randomBytes(12)
  const encrypted = await webcrypto.subtle.encrypt({
    name: 'AES-GCM',
    iv,
    additionalData: albumFileContext(id, file),
  }, key, data)
  await writeFile(join(uploadDir, albumFilePath(id, file)), Buffer.concat([iv, Buffer.from(encrypted)]))
}

const manifest = []
for (const filename of filenames) {
  const imageId = filename.slice(0, -4)
  const [image, thumbnail] = await Promise.all([
    readFile(join(sourceDir, filename)),
    readFile(join(sourceDir, imageId + '-thumb.jpg')),
  ])
  await seal(imageId + '.bin', image)
  manifest.push({ id: imageId, thumbnail: 'data:image/jpeg;base64,' + thumbnail.toString('base64') })
}
await seal('index.bin', Buffer.from(JSON.stringify(manifest)))
await writeFile(join(outputDir, 'share-fragment.txt'), '#album=' + id + '.' + rawKey.toString('base64url'), { mode: 0o600 })
console.log('已加密 ' + manifest.length + ' 张照片。发布仅使用 upload 目录。')

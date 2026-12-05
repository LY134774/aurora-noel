import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'

const albumDirectory = fileURLToPath(new URL('./.local-album/', import.meta.url))
const albumUrl = filename => '/@fs/' + encodeURI(normalizePath(albumDirectory)) + filename

export default defineConfig(({ command, mode, isPreview }) => {
  const single = mode === 'single'
  const local = command === 'serve' && mode === 'local-album' && !isPreview
  const photos = local && existsSync(albumDirectory)
    ? readdirSync(albumDirectory).filter(name => /^\d+\.jpg$/.test(name)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
      .map((name, index) => ({
        id: 'album-' + (index + 1),
        name: '照片 ' + (index + 1),
        url: albumUrl(name),
        thumbnail: albumUrl(name.replace('.jpg', '-thumb.jpg')),
      }))
    : []
  const fallbackAudio = command === 'build' && single
    ? 'data:audio/mpeg;base64,' + readFileSync(new URL('./public/audio/silent-night-music-box.mp3', import.meta.url)).toString('base64')
    : null
  return {
    base: './',
    plugins: [
      react(),
      {
        name: 'inline-cover-animation',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            const source = filename => readFileSync(new URL('./src/' + filename, import.meta.url), 'utf8')
            const random = source('random.js').replace(/^export /, '')
            const animation = source('intro.jsx').replace(/^import[^\n]+\n/, '').replace(/^export /m, '')
            return html.replace('/* cover-animation */', () => [
              random,
              animation,
              "const stopAnimation = animateIntro(cover.querySelector('canvas'));",
              "if (stopAnimation) cover.addEventListener('aurora:leave', stopAnimation, { once: true });",
            ].join('\n'))
          },
        },
      },
      {
        name: 'show-cover-before-site-styles',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          handler(html, context) {
            if (single) return html
            // The cover has its own styles, so the scene stylesheet can load without blocking it.
            const entry = html.replace(/<link rel="stylesheet"([^>]+)>/g,
              '<link rel="stylesheet"$1 media="print" onload="this.media=\'all\'">')
            const scene = Object.values(context.bundle ?? {}).find(
              chunk => chunk.type === 'chunk' && chunk.isDynamicEntry && chunk.name === 'scene',
            )
            if (!scene) return entry
            return {
              html: entry,
              tags: [{ tag: 'link', attrs: { rel: 'modulepreload', href: './' + scene.fileName, crossorigin: true } }],
            }
          },
        },
      },
    ],
    define: {
      __LOCAL_ALBUM__: JSON.stringify(photos),
      __INLINE_FALLBACK_AUDIO__: JSON.stringify(fallbackAudio),
    },
    build: {
      cssCodeSplit: false,
      outDir: single ? 'dist-single' : 'dist',
      rollupOptions: { output: { inlineDynamicImports: single } },
    },
  }
})

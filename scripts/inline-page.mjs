import { readFileSync, writeFileSync } from 'node:fs'

const dist = new URL('../dist-single/', import.meta.url)
const entry = new URL('index.html', dist)
const html = readFileSync(entry, 'utf8')
const script = /<script type="module"[^>]* src="(\.\/assets\/[\w.-]+\.js)"><\/script>/
const stylesheet = /<link rel="stylesheet"[^>]* href="(\.\/assets\/[\w.-]+\.css)">/
const favicon = /<link rel="icon" type="image\/png" href="\.\/favicon\.png"\s*\/?>/
if (!script.test(html) || !stylesheet.test(html) || !favicon.test(html)) {
  throw new Error('Vite 输出与单文件页面模板不匹配')
}

const result = html
  .replace(script, (_, asset) => {
    const code = readFileSync(new URL(asset, dist), 'utf8').replace(/<\/script/gi, '<\\/script')
    return '<script type="module">' + code + '</script>'
  })
  .replace(stylesheet, (_, asset) => {
    const file = new URL(asset, dist)
    const styles = readFileSync(file, 'utf8').replace(
      /url\((['"]?)(\.\.\/fonts\/[\w.-]+\.woff2)\1\)/g,
      (_, quote, font) => 'url(data:font/woff2;base64,' + readFileSync(new URL(font, file)).toString('base64') + ')',
    )
    return '<style>' + styles.replace(/<\/style/gi, '<\\/style') + '</style>'
  })
  .replace(favicon, '<link rel="icon" type="image/png" href="data:image/png;base64,' +
    readFileSync(new URL('favicon.png', dist)).toString('base64') + '">')

writeFileSync(entry, result)
console.log('单文件 HTML 已生成')

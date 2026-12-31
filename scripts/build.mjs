import { build } from 'vite'
import { parseArgs } from 'node:util'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { readProject, collectNotices, embed } from './pack.mjs'
import { compactViewer } from './compact.mjs'
import { serialize } from '../src/lib/artifacts.js'

const { values } = parseArgs({
  options: {
    artifacts: { type: 'string' }, viewer: { type: 'boolean' },
    out: { type: 'string' },
  },
})
if (values.viewer && values.artifacts) throw new Error('Choose either --viewer or --artifacts.')
// The default index is a drop-in replacement for the file in dbt's target/.
// Only an explicit --artifacts export should pin a project in the HTML.
const data = values.artifacts ? readProject(values.artifacts) : null
const target = resolve(values.out || 'dist/index.html')
if (!target.endsWith('.html') || target === resolve('index.html')) {
  throw new Error('Choose an HTML output path other than the source index.html.')
}
const notices = collectNotices()
const result = await build({ plugins: [notices.plugin], build: { write: false } })
const [file] = result.output
if (result.output.length !== 1 || file.fileName !== 'index.html') {
  throw new Error('The build must produce exactly one HTML file.')
}
const template = compactViewer(file.source).replace(/[ \t]*\r*\n/g, '\n').replace('</body>', () =>
  '<script type="application/json" id="licenses">' + serialize(notices.text()) + '</script></body>')
if (Buffer.byteLength(template) >= 1024 * 1024) {
  throw new Error('The standalone viewer must be smaller than 1 MiB before embedding project data.')
}
const html = embed(template, data)
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, html)
console.log(target, '·', data ? data.items.length + ' resources' : 'viewer', '·',
  Buffer.byteLength(html), 'bytes ·', gzipSync(html).length, 'gzip')

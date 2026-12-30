import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { normalize, serialize } from '../src/lib/artifacts.js'

export function readProject(directory) {
  function read(file) {
    const path = join(directory, file)
    try {
      return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
    } catch (error) {
      throw new Error('Unable to read ' + path + '. ' + error.message)
    }
  }
  const manifest = read('manifest.json')
  const catalog = existsSync(join(directory, 'catalog.json')) ? read('catalog.json') : null
  return normalize(manifest, catalog)
}

export function embed(html, data) {
  const placeholder = '<script type="application/json" id="dbt-data">null</script>'
  if (!html.includes(placeholder)) throw new Error('The HTML template is missing its dbt data block.')
  return html.replace(placeholder, () => placeholder.replace('null', () => serialize(data)))
}

// Track the actual client packages. The worker's bundler runs separately and
// Dagre ships graphlib inside its own bundle, so include those explicitly.
export function collectNotices() {
  const packages = new Set(['@dagrejs/dagre', '@dagrejs/graphlib', 'open-props'].map(name => resolve('node_modules', name)))
  return {
    plugin: {
      name: 'client-package-notices',
      renderChunk(_, chunk) {
        for (const id of Object.keys(chunk.modules)) {
          const dir = id.replaceAll('\\', '/').match(/^.*\/node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0]
          if (dir) packages.add(dir.replace(/^\0/, ''))
        }
      },
    },
    text() {
      const licenses = new Set()
      for (const folder of packages) {
        const filename = readdirSync(folder).find(name => /^licen[cs]e(\.(md|txt))?$/i.test(name))
        const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
        if (!filename) throw new Error('Missing distribution notice for ' + pkg.name)
        licenses.add(pkg.name + ' ' + pkg.version + '\n\n' + readFileSync(join(folder, filename), 'utf8').trim())
      }
      return [...licenses].sort().join('\n\n')
    },
  }
}

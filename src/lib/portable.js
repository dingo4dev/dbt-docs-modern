import { normalize, serialize } from './artifacts'

// Save the unmounted viewer once. HTML exports must never carry over an old
// project's payload, a live dialog, search values or Vue Flow's transient DOM.
const seed = document.getElementById('dbt-data')
let embedded = JSON.parse(seed.textContent)
seed.textContent = ''
const template = import.meta.env.PROD ? document.documentElement.cloneNode(true) : null
export const canExport = Boolean(template)
export const licenses = JSON.parse(document.getElementById('licenses')?.textContent || '""')

export async function startProject() {
  if (embedded) {
    const data = embedded
    embedded = null
    return data
  }
  if (!['https:', 'http:'].includes(location.protocol)) return null

  // Only the explicit viewer-only build needs a server.
  const optional = async response => response.ok ? response.json() : null
  const bases = [...new Set(['./', '/demo/', '/'].map(base => new URL(base, location.href).href))]
  for (const base of bases) {
    try {
      const raw = await fetch(base + 'manifest.json').then(optional)
      if (!raw) continue
      const catalog = await fetch(base + 'catalog.json').then(optional).catch(() => null)
      return normalize(raw, catalog)
    } catch {
      // The next deployment location may hold the artifacts.
    }
  }
  return null
}

export async function fromFiles(files) {
  if (!files.length || files.length > 2) throw new Error('Select a manifest and an optional catalog.')
  let manifest, catalog
  for (const file of files) {
    let data
    try {
      data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
    } catch {
      throw new Error('Could not read ' + file.name + ' as JSON.')
    }
    const schema = String(data?.metadata?.dbt_schema_version || '')
    const node = Object.values(data?.nodes || {})[0]
    const looksLikeCatalog = schema.includes('/catalog/') || (!schema.includes('/manifest/') &&
      (file.name.toLowerCase().includes('catalog') || (node?.metadata && !node?.resource_type)))
    if (looksLikeCatalog) {
      if (catalog) throw new Error('Select only one catalog.')
      catalog = data
    } else {
      if (manifest) throw new Error('Select only one manifest.')
      manifest = data
    }
  }
  if (!manifest) throw new Error('Select manifest.json as well. The catalog contains no lineage.')
  return normalize(manifest, catalog)
}

export function downloadProject(data) {
  const target = template.querySelector('#dbt-data')
  target.textContent = serialize(data)
  const blob = new Blob(['<!doctype html>\n', template.outerHTML], { type: 'text/html;charset=utf-8' })
  target.textContent = ''
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = (data.project.replace(/[^\w.-]+/g, '-') || 'dbt') + '-docs.html'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

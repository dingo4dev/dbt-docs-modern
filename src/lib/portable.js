import { isCatalog, manifestNames, normalize, serialize } from './artifacts'

// Save the unmounted viewer once. HTML exports must never carry over an old
// project's payload, a live dialog, search values or Vue Flow's transient DOM.
const seed = document.getElementById('dbt-data')
let embedded = JSON.parse(seed.textContent)
seed.textContent = ''
const template = import.meta.env.PROD ? document.documentElement.cloneNode(true) : null
export const canExport = Boolean(template)
export const licenses = JSON.parse(document.getElementById('licenses')?.textContent || '""')

// Resolve against the document, never a global /demo/ or root directory.
// A deployment can serve several unrelated dbt projects on the same host.
async function fetchArtifact(name) {
  let response
  try {
    response = await fetch(new URL(name, location.href), { cache: 'no-store', mode: 'same-origin' })
  } catch {
    throw new Error('Unable to reach ' + name + '. Check that this folder is being served.')
  }
  if (response.status === 404 || response.status === 410) return null
  if (!response.ok) throw new Error('Could not load ' + name + ' (HTTP ' + response.status + ').')
  const content = await response.text()
  // Some static hosts return their HTML entry point with a 200 for missing files.
  if (/^\s*</.test(content)) return null
  try {
    return JSON.parse(content) ?? {}
  } catch {
    throw new Error('Could not read ' + name + ' as JSON.')
  }
}

async function fetchManifest() {
  for (const name of manifestNames) {
    const manifest = await fetchArtifact(name)
    if (manifest !== null) return manifest
  }
  throw new Error('No manifest.json or metadata.json found beside index.html. Serve the dbt files together or open them below.')
}

export async function startProject() {
  if (embedded) {
    const data = embedded
    embedded = null
    return { data }
  }
  if (!['https:', 'http:'].includes(location.protocol)) return {}

  // A missing or unreadable catalog should never hide the manifest's lineage.
  let warning = ''
  const [manifest, catalog] = await Promise.all([
    fetchManifest(),
    fetchArtifact('catalog.json').catch(error => {
      warning = error.message
      return null
    }),
  ])
  if (catalog !== null && !isCatalog(catalog)) warning = 'The adjacent catalog.json is not a dbt catalog.'
  return { data: normalize(manifest, warning ? null : catalog), warning }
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

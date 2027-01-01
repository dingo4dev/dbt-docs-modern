// This module runs in both Node (build) and the browser (file import).
export const manifestNames = ['manifest.json', 'metadata.json']
const collections = [
  'nodes', 'sources', 'metrics', 'exposures', 'semantic_models', 'saved_queries', 'unit_tests'
]
const record = value => value && typeof value === 'object' && !Array.isArray(value)
const strings = value => Array.isArray(value) ? value.filter(v => typeof v === 'string') : []
const unique = values => [...new Set(values)]
const lower = value => value.toLowerCase()
const text = value => typeof value === 'string' ? value : ''
const label = value => text(value) || (typeof value === 'number' ? String(value) : '')
const compact = obj => Object.fromEntries(Object.entries(obj).filter(([, value]) =>
  value !== '' && value != null && (!Array.isArray(value) || value.length > 0)
))

function getColumns(raw) {
  if (!record(raw)) return []
  return Object.entries(raw).map(([key, value]) => ({ ...value, name: text(value?.name) || key }))
}

function groupByName(columns, key) {
  const groups = new Map()
  for (const col of columns) {
    const name = key(col.name)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(col)
  }
  return groups
}

// Catalog order reflects the physical relation. A folded name must be unique on
// both sides, otherwise matching it could put a description on the wrong field.
export function mergeColumns(manifestColumns, catalogColumns) {
  const docs = getColumns(manifestColumns)
  const db = getColumns(catalogColumns)
  const exact = groupByName(docs, name => name)
  const folded = groupByName(docs, lower)
  const physical = groupByName(db, lower)
  const matches = new Map()
  const used = new Set()
  for (const col of db) {
    const candidates = exact.get(col.name)
    const key = lower(col.name)
    const match = candidates?.length === 1 ? candidates[0] :
      folded.get(key)?.length === 1 && physical.get(key)?.length === 1 ? folded.get(key)[0] : null
    if (match && !used.has(match)) {
      matches.set(col, match)
      used.add(match)
    }
  }
  function combine(doc, col) {
    return compact({
      name: doc?.name || col.name,
      physical: col ? true : undefined,
      type: text(col?.type) || text(doc?.data_type),
      description: text(doc?.description) || text(col?.comment),
      constraints: Array.isArray(doc?.constraints)
        ? doc.constraints.map(c => text(c?.type) || text(c)).filter(Boolean) : [],
    })
  }
  return [
    ...db.sort((a, b) => (a.index ?? Infinity) - (b.index ?? Infinity)).map(c => combine(matches.get(c), c)),
    ...docs.filter(c => !used.has(c)).map(c => combine(c, null)),
  ]
}

export function isCatalog(data) {
  return record(data?.nodes) && !text(data.metadata?.dbt_schema_version).includes('/manifest/')
}

// Keep the warning in offline exports without embedding run IDs or warehouse errors.
function catalogWarning(meta, catalog) {
  const messages = []
  const run = catalog?.metadata?.invocation_id
  if (run && meta.invocation_id && run !== meta.invocation_id) {
    messages.push('The catalog comes from a different dbt run. Column metadata may be out of date.')
  }
  if (catalog?.errors?.length) {
    messages.push('dbt reported errors while building the catalog. Some column metadata may be missing.')
  }
  return messages.join(' ')
}

export function normalize(manifest, catalog = null) {
  if (!record(manifest?.nodes) || text(manifest.metadata?.dbt_schema_version).includes('/catalog/')) {
    throw new Error('Choose a dbt manifest.json containing the project nodes.')
  }
  if (catalog && !isCatalog(catalog)) {
    throw new Error('The catalog file must be a dbt catalog.json.')
  }
  const meta = manifest.metadata || {}
  const resources = new Map()
  for (const collection of collections) {
    for (const [key, node] of Object.entries(manifest[collection] || {})) {
      if (!record(node)) continue
      const id = text(node.unique_id) || key
      const kind = text(node.resource_type) || id.split('.')[0]
      if (!id || resources.has(id) || !kind) continue
      const db = catalog?.[kind === 'source' ? 'sources' : 'nodes']?.[id]
      const n = text(node.name) || id
      const version = label(node.version)
      const name = kind === 'source' && node.source_name
        ? node.source_name + '.' + n
        : n + (version ? ' v' + version : '')
      const cfg = node.config || {}
      const refs = manifest.parent_map?.[id]
      const path = (text(node.original_file_path) || text(node.path)).replaceAll('\\', '/')
      const stats = Object.values(db?.stats || {}).filter(s =>
        s?.include && s.value != null && s.label && label(s.value)
      ).map(s => [text(s.label), label(s.value)])
      const test = node.test_metadata
      const info = compact({
        Owner: text(node.owner?.name) || text(db?.metadata?.owner),
        Group: text(node.group) || text(cfg.group),
        Access: text(node.access),
        Maturity: text(node.maturity),
        Label: text(node.label),
        Calculation: text(node.calculation_method),
        Expression: text(node.expression),
        Timestamp: text(node.timestamp),
        'Latest version': label(node.latest_version),
        'Source description': text(node.source_description),
        'Test severity': text(cfg.severity),
      })
      resources.set(id, compact({
        id, name, kind, path, version, fqn: strings(node.fqn),
        rawName: name === n ? undefined : n,
        package: text(node.package_name) || id.split('.')[1],
        alias: text(node.alias) || text(node.identifier),
        schema: text(node.schema) || text(db?.metadata?.schema),
        database: text(node.database) || text(db?.metadata?.database),
        relation: text(node.relation_name),
        mat: kind === 'model' ? text(cfg.materialized) : '',
        variant: text(node.type),
        source: text(node.source_name),
        hidden: node.docs?.show === false || cfg.docs?.show === false || undefined,
        tags: unique([...strings(node.tags), ...strings(cfg.tags)]),
        description: text(node.description).trim() || text(db?.metadata?.comment),
        columns: mergeColumns(node.columns, db?.columns),
        code: text(node.raw_code) || text(node.raw_sql),
        compiled: text(node.compiled_code) || text(node.compiled_sql),
        language: text(node.language),
        column: text(node.column_name) || text(test?.kwargs?.column_name),
        testName: text(test?.name),
        updated: label(db?.stats?.last_modified?.value) || label(node.created_at),
        refs: unique(strings(Array.isArray(refs) ? refs : node.depends_on?.nodes)),
        info: [...Object.entries(info), ...stats],
      }))
    }
  }
  const items = [...resources.values()]
  const project = text(meta.project_name) || items.find(r => r.kind === 'model')?.package || items[0]?.package || 'dbt'
  return compact({
    project, items,
    generated: text(meta.generated_at),
    version: text(meta.dbt_version),
    adapter: text(meta.adapter_type),
    catalog: Boolean(catalog),
    catalogGenerated: text(catalog?.metadata?.generated_at),
    catalogWarning: catalogWarning(meta, catalog),
  })
}

export function serialize(data) {
  return JSON.stringify(data).replaceAll('&', '\\u0026').replaceAll('<', '\\u003c').replaceAll('>', '\\u003e')
}

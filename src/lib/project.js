import { columnIndex } from './columns.js'

export const isTest = item => item.kind === 'test' || item.kind === 'unit_test'
export const visible = item => !item.hidden && !isTest(item)
export const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)
export const kindName = kind => kind.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())
export const plural = kind => ({ analysis:'Analyses', metric:'Metrics', saved_query:'Saved queries' })[kind] || kindName(kind) + 's'
export const kindOrder = ['model', 'source', 'seed', 'snapshot', 'metric', 'exposure', 'analysis', 'semantic_model', 'saved_query', 'test', 'unit_test']
export function kindSort(a, b) {
  const order = kind => kindOrder.includes(kind) ? kindOrder.indexOf(kind) : kindOrder.length
  return order(a) - order(b) || a.localeCompare(b)
}

export function buildProject(data) {
  const byId = new Map()
  const duplicates = new Map()
  const items = (data.items || []).map(row => {
    const item = {
      columns: [], tags: [], info: [], refs: [], ...row,
      up: [], down: [], tests: [], missing: [],
    }
    item.search = [item.id, item.name, item.alias, item.source, item.path, item.description,
      item.database, item.schema, item.relation, item.mat, ...item.tags, ...item.columns.map(c => c.name)]
      .filter(Boolean).join(' ').toLowerCase()
    byId.set(row.id, item)
    duplicates.set(item.name, (duplicates.get(item.name) || 0) + 1)
    return item
  }).sort(byName)
  const edges = []
  let unresolved = 0
  for (const item of items) {
    item.title = duplicates.get(item.name) > 1 ? item.name + ' · ' + (item.package || item.kind) : item.name
    for (const id of item.refs) {
      const parent = byId.get(id)
      if (parent) {
        item.up.push(parent)
        parent.down.push(item)
        if (isTest(item)) parent.tests.push(item)
        edges.push({ source: id, target: item.id })
      } else {
        item.missing.push(id)
        unresolved++
      }
    }
  }
  const kinds = [...new Set(items.map(r => r.kind))].sort(kindSort)
  const main = items.filter(r => r.kind === 'model' && visible(r))
  const score = r => r.up.length + r.down.filter(visible).length + (r.mat === 'table' ? 1 : 0)
  const focus = main.find(r => r.name === 'fct_orders' && r.package === data.project) ||
    main.reduce((best, r) => !best || score(r) > score(best) ? r : best, null) || items.find(visible) || items[0]
  const points = columnIndex(items)
  return { data, items, byId, kinds, edges, unresolved, focus, points }
}

export function searchItems(items, query) {
  const needle = query.toLowerCase().trim()
  if (!needle) return items
  const parts = needle.split(/\s+/)
  const rank = r => {
    const name = r.name.toLowerCase()
    return name === needle ? 0 : name.startsWith(needle) ? 1 : name.includes(needle) ? 2 : isTest(r) ? 5 : 3
  }
  return items.filter(item => parts.every(p => item.search.includes(p))).sort((a, b) => rank(a) - rank(b))
}

export function dateLabel(date) {
  if (!date) return ''
  const time = new Date(/^\d+(\.\d+)?$/.test(date) ? Number(date) * 1000 : date)
  return Number.isNaN(+time) ? date : time.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function foldersFor(item) {
  const parts = (item.path || '').split('/').filter(Boolean)
  parts.pop()
  if (['models','seeds','snapshots','analysis','analyses','data','tests'].includes(parts[0])) parts.shift()
  if (item.source) parts.push(item.source)
  return parts
}

export function resourceTree(items) {
  const root = { name: 'Project', children: new Map(), items: [], count: 0 }
  for (const item of items) {
    let branch = root
    for (const name of [plural(item.kind), ...foldersFor(item)]) {
      if (!branch.children.has(name)) {
        branch.children.set(name, { name, key: (branch.key || '') + '/' + name, children: new Map(), items: [], count: 0 })
      }
      branch = branch.children.get(name)
      branch.count++
    }
    branch.items.push(item)
  }
  return root
}

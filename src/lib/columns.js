import { projections } from './projections.js'

const key = (id, name) => JSON.stringify([id, name])

export function columnIndex(items) {
  const points = new Map()
  const fields = new Map()
  const physical = new Set(items.filter(item => item.columns.some(c => c.physical)))
  function index(item, column) {
    const point = { item, column, up: [], down: [] }
    points.set(key(item.id, column.name), point)
    const byName = fields.get(item.id)
    const folded = column.name.toLowerCase()
    // Ambiguous identifiers cannot be reconciled across SQL dialects.
    byName.set(folded, byName.has(folded) ? null : point)
    item.graphColumns.push(column)
    return point
  }
  function field(item, name) {
    const byName = fields.get(item.id)
    const folded = name.toLowerCase()
    if (byName.has(folded)) return byName.get(folded)
    if (physical.has(item)) return null
    return index(item, { name, inferred: true })
  }
  function connect(source, target, evidence) {
    const edge = { source: source.item.id, target: target.item.id,
      from: source.column.name, to: target.column.name, ...evidence }
    source.down.push(edge)
    target.up.push(edge)
  }
  // Confidence belongs to a link. The existing column.inferred flag only
  // means that the SQL supplied a field missing from the metadata.
  const unresolved = []
  function possibleParent(target) {
    const { item, column } = target
    if (target.up.length || (physical.has(item) && !column.physical)) return
    const folded = column.name.toLowerCase()
    let candidate
    for (const parent of item.up) {
      const source = fields.get(parent.id).get(folded)
      if (source === null) return // Ambiguous spelling in this parent.
      if (!source || (physical.has(parent) && !source.column.physical)) continue
      if (candidate) return
      candidate = source
    }
    if (candidate) connect(candidate, target, { inferred: true })
  }
  // Resolve parents before children so that SELECT * can include the output
  // columns of ephemeral models with no catalog entry. Cycles stay unresolved.
  const waiting = new Map()
  const ready = []
  for (const item of items) {
    fields.set(item.id, new Map())
    item.graphColumns = []
    for (const column of item.columns) index(item, column)
    waiting.set(item.id, item.up.length)
    if (!item.up.length) ready.push(item)
  }
  for (const item of ready) {
    const results = projections(item)
    if (!results) {
      for (const point of fields.get(item.id).values()) unresolved.push(point)
    }
    for (const result of results || []) {
      if (!result.refs) {
        unresolved.push(fields.get(item.id).get(result.name.toLowerCase()))
        continue
      }
      const target = field(item, result.name)
      if (!target) continue
      const inputs = new Set()
      for (const ref of result.refs) {
        const parent = item.up.find(p => p.id === ref.id)
        const source = parent && field(parent, ref.name)
        if (source) inputs.add(source)
      }
      for (const source of inputs) {
        connect(source, target, { expression: result.expression || 'SELECT *', compiled: !!item.compiled })
      }
    }
    for (const child of item.down) {
      const count = waiting.get(child.id) - 1
      waiting.set(child.id, count)
      if (!count) ready.push(child)
    }
  }
  // Finish resolving SQL before considering any name matches. An excluded
  // or off-screen parent participates in exactly the same ambiguity check.
  for (const target of unresolved) if (target) possibleParent(target)
  return points
}

export function columnTrace(project, id, name, filters, direct = false) {
  const root = project.points.get(key(id, name))
  if (!root) return null
  const columns = new Map()
  const edges = new Set()
  const include = point => {
    if (!columns.has(point.item)) columns.set(point.item, new Set())
    columns.get(point.item).add(point.column)
  }
  include(root)
  // Never reverse direction midway. Two inputs of one aggregate do not
  // necessarily depend on each other.
  for (const direction of ['up', 'down']) {
    const queue = new Set([root])
    for (const point of queue) {
      for (const link of point[direction]) {
        const next = direction === 'up' ? project.points.get(key(link.source, link.from))
          : project.points.get(key(link.target, link.to))
        if (!next || (next.item.hidden && !filters.hidden)) continue
        edges.add(link)
        include(next)
        if (!direct) queue.add(next)
      }
    }
  }
  const items = [...columns].map(([item, visible]) => ({
    ...item, columns: item.graphColumns.filter(c => visible.has(c)), tracing: true,
    excluded: filters.excluded.includes(item.kind) || !!filters.excludedIds?.has(item.id),
  }))
  return { items, edges: [...edges], trace: { id, name, title: root.item.title } }
}

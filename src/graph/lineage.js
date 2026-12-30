import { foldersFor, isTest, kindName, plural } from '../lib/project.js'

export function scopeItems(project, focus, scope, filters) {
  const root = project.byId.get(focus)
  const ids = new Set()
  if (scope !== 'project' && root) {
    ids.add(root.id)
    for (const direction of ['up', 'down']) {
      const seen = new Set([root.id])
      const pending = [...root[direction]]
      while (pending.length) {
        const item = pending.pop()
        if (seen.has(item.id)) continue
        seen.add(item.id)
        ids.add(item.id)
        if (scope === 'related') pending.push(...item[direction])
      }
    }
  }
  const items = project.items.filter(item => {
    if (scope !== 'project' && !ids.has(item.id)) return false
    if (isTest(item) && !filters.tests) return false
    if (item.hidden && !filters.hidden) return false
    return !filters.excluded.includes(item.kind)
  })
  const members = new Set(items.map(item => item.id))
  const edges = project.edges.filter(e => members.has(e.source) && members.has(e.target))
  return { items, edges }
}

function layerFor(item) {
  if (item.kind !== 'model') return plural(item.kind)
  const dirs = foldersFor(item)
  const name = dirs.findLast(d => /^(staging|intermediate|marts|bronze|silver|gold)$/i.test(d))
  return kindName(name || dirs[0] || 'Models')
}

export function groupLayers(graph) {
  const groups = new Map(), lookup = new Map(), wires = new Map()
  for (const item of graph.items) {
    const name = layerFor(item)
    const id = 'layer-' + name
    if (!groups.has(id)) groups.set(id, { id, name, title: name, kind: 'layer', members: [], columns: [] })
    groups.get(id).members.push(item)
    lookup.set(item.id, id)
  }
  for (const edge of graph.edges) {
    const source = lookup.get(edge.source), target = lookup.get(edge.target)
    if (source === target) continue
    wires.set(JSON.stringify([source, target]), { source, target })
  }
  return { items: [...groups.values()], edges: [...wires.values()], lookup }
}

export const headerHeight = 68
export const fieldLimit = 9
export const expandedLimit = 16
export const rowHeight = 26
export const traceRowHeight = 36
export const stackedHeader = 36
export function dimensions(item, expanded, compact) {
  if (item.tracing) {
    const header = compact ? stackedHeader : headerHeight
    return { id: item.id, width: 246, height: header + 13 + item.columns.length * traceRowHeight, full: true }
  }
  const count = expanded ? (item.graphColumns || item.columns).length : 0
  const full = expanded === 'all'
  const width = compact ? 168 : count ? 296 : Math.max(226, Math.min(295, item.title.length * 8 + 32))
  const rows = Math.min(count, full ? expandedLimit : fieldLimit)
  const height = headerHeight + (count ? 13 + rows * rowHeight : 0) + (count > fieldLimit ? 34 : 0)
  return { id: item.id, width, height, full }
}

export function isFan(graph, origin) {
  if (graph.items.length < 2 || graph.edges.length !== graph.items.length - 1) return false
  return graph.edges.every(e => (e.target === origin) !== (e.source === origin))
}

export function fitBounds(nodes, width, height, mini) {
  if (!nodes.length || !width || !height) return { x: 0, y: 0, zoom: 1 }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const node of nodes) {
    x0 = Math.min(x0, node.position.x)
    y0 = Math.min(y0, node.position.y - (node.data.heading?.offset || 0))
    x1 = Math.max(x1, node.position.x + node.width)
    y1 = Math.max(y1, node.position.y + node.height)
  }
  const pad = width < 680 ? 12 : Math.min(58, width * .04)
  // The stacked view routes between column rows outside the sides of the cards.
  if (nodes[0].data.stacked) { x0 -= 50; x1 += 50 }
  const top = Math.min(30, height * .055)
  const bottom = Math.min(height * .21, mini ? 94 : 65)
  const zoom = Math.max(.005, Math.min(1.25, (width - 2 * pad) / (x1 - x0), (height - top - bottom) / (y1 - y0)))
  return {
    zoom,
    x: (width - (x1 + x0) * zoom) / 2,
    y: (height + top - bottom - (y1 + y0) * zoom) / 2,
  }
}

// A filter or a column toggle can move every rank in the graph. Preserve a
// manually zoomed view around the card being read, or its nearest survivor.
export function anchoredView(before, after, view, width, height, mini, preferred) {
  const fit = fitBounds(before, width, height, mini)
  if (Math.abs(view.zoom - fit.zoom) < .0001 &&
    Math.abs(view.x - fit.x) < 1 && Math.abs(view.y - fit.y) < 1) return null
  const next = new Map(after.map(n => [n.id, n]))
  let best = Infinity, result = null
  const { zoom } = view
  for (const old of before) {
    const node = next.get(old.id)
    if (!node) continue
    const x = (old.position.x + old.width / 2) * zoom + view.x
    const y = old.position.y * zoom + view.y
    const distance = old.id === preferred ? -1 : Math.hypot(x - width / 2, y + headerHeight * zoom / 2 - height / 2)
    if (distance >= best) continue
    best = distance
    const left = Math.min(Math.max(x - node.width * zoom / 2, 10), Math.max(10, width - 10 - node.width * zoom))
    const top = Math.min(Math.max(y, 10), Math.max(10, height - 70 - node.height * zoom))
    result = { zoom, x: left - node.position.x * zoom, y: top - node.position.y * zoom }
  }
  return result
}

// Connect long edges through the empty channels reserved by Dagre. A plain
// Bézier between endpoints can otherwise cross an intervening resource.
export function edgePath(edge) {
  const { sourceX, sourceY, targetX, targetY, data } = edge
  const { vertical, orthogonal, lanes, bypass } = data
  const point = (u, v) => vertical ? v + ',' + u : u + ',' + v
  let [a, b] = vertical ? [sourceY, sourceX] : [sourceX, sourceY]
  const [x, y] = vertical ? [targetY, targetX] : [targetX, targetY]
  let d = 'M' + point(a, b)
  if (data.side) {
    const sign = data.side === 'right' ? 1 : -1
    const outside = sign * (Math.max(sign * a, sign * x) + 22 + 9 * data.lane)
    const r = Math.min(10, Math.abs(y - b) / 2)
    const corner = outside - sign * r
    const offset = Math.sign(y - b) * r
    return d + ' H' + corner + ' Q' + outside + ',' + b + ' ' + outside + ',' + (b + offset) +
      ' V' + (y - offset) + ' Q' + outside + ',' + y + ' ' + corner + ',' + y + ' H' + x
  }
  if (bypass && x - a > 90) {
    return d + ' v18 H' + bypass + ' V' + (x - 14) + ' H' + y + ' V' + x
  }
  const bend = (u, v) => {
    const mid = (a + u) / 2
    if (u < a + 8) {
      const row = Math.abs(v - b) < 35 ? Math.min(b, v) - 60 : (b + v) / 2
      return ' L' + point(a + 22, b) + ' L' + point(a + 22, row) + ' L' + point(u - 22, row) +
        ' L' + point(u - 22, v) + ' L' + point(u, v)
    }
    if (orthogonal) return ' L' + point(mid, b) + ' L' + point(mid, v) + ' L' + point(u, v)
    return ' C' + point(mid, b) + ' ' + point(mid, v) + ' ' + point(u, v)
  }
  if (lanes?.length && a < lanes[0][0] && x > lanes.at(-1)[1]) {
    for (const [start, end, row] of lanes) {
      d += bend(start, row) + ' L' + point(end, row)
      a = end
      b = row
    }
  }
  return d + bend(x, y)
}

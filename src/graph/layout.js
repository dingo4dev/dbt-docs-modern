import dagre from '@dagrejs/dagre'

// Only dimensions and IDs go to the worker. SQL, column text and the resource
// index remain on the UI thread.
export function arrange({ nodes, edges, origin, vertical, compact, fan, stacked, preview }) {
  const graph = new dagre.graphlib.Graph()
  graph.setGraph({
    rankdir: vertical ? 'TB' : 'LR',
    ranksep: vertical ? 82 : preview ? 90 : 112,
    nodesep: 26,
    ...(nodes.length > 180 && { ranker: 'longest-path' }),
  })
  graph.setDefaultEdgeLabel(() => ({}))
  // The layout engine only receives local keys, including for arbitrary IDs
  // from user-supplied manifests.
  const keys = new Map(nodes.map((node, i) => [node.id, 'n' + i]))
  for (const node of nodes) graph.setNode(keys.get(node.id), { width: node.width, height: node.height })
  for (const e of edges) graph.setEdge(keys.get(e.source), keys.get(e.target))
  const cycles = !dagre.graphlib.alg.isAcyclic(graph)
  dagre.layout(graph)
  const positions = nodes.map(n => {
    const p = graph.node(keys.get(n.id))
    return { id: n.id, x: p.x - n.width / 2, y: p.y - n.height / 2, width: n.width, height: n.height }
  })
  if (stacked) {
    // Keep Dagre's dependency order. Alternate sides by rank so the two
    // arrows meeting at a column remain visually distinct on a phone.
    let top = 0, rank, side = 'left'
    const linked = new Set(nodes.filter(n => n.linked).map(n => n.id))
    for (const p of [...positions].sort((a, b) => Number(linked.has(b.id)) - Number(linked.has(a.id)) ||
      a.x - b.x || a.y - b.y)) {
      if (rank !== p.x) {
        rank = p.x
        side = side === 'left' ? 'right' : 'left'
      }
      Object.assign(p, { x: 0, y: top, side })
      top += p.height + 13
    }
    return { positions, lanes: [], cycles }
  }
  const indexed = new Map(positions.map(p => [p.id, p]))
  const lanes = edges.map(edge => {
    const points = graph.edge(keys.get(edge.source), keys.get(edge.target)).points
    if (points.length < 5) return null
    const axis = vertical ? 'y' : 'x', row = vertical ? 'x' : 'y'
    const middle = []
    for (let i = 2; i < points.length - 1; i += 2) {
      const p = points[i]
      middle.push([points[i-1][axis] + 10, points[i+1][axis] - 10, p[row]])
    }
    return middle
  })
  const center = indexed.get(origin)
  if (!fan || !center || cycles) return { positions, lanes, cycles }

  const inputs = edges.filter(e => e.target === origin).map(e => indexed.get(e.source))
  const outputs = edges.filter(e => e.source === origin).map(e => indexed.get(e.target))
  const sortY = (a, b) => a.y - b.y
  // A direct neighborhood can include several independent rows. Align their
  // labels and the focused table even when it has expanded columns.
  if (compact) {
    // Keep a gutter for links into a second row. Wider cards (expanded
    // columns) get additional room without overlapping the paired card.
    const slot = Math.max(168, ...inputs.concat(outputs).map(p => p.width))
    const mid = slot + 12
    const pair = (list, start) => {
      let y = start
      for (let i = 0; i < list.length; i += 2) {
        const a = list[i], b = list[i+1]
        a.y = y
        a.x = b ? slot - a.width : mid - a.width / 2
        if (b) {
          b.y = y
          b.x = slot + 24
        }
        y += Math.max(a.height, b?.height || 0) + 46
      }
      return y
    }
    center.x = mid - center.width / 2
    center.y = pair(inputs, 0)
    pair(outputs, center.y + center.height + 46)
    outputs.forEach((p, i) => { if (i >= 2) p.bypass = mid })
  } else if (!vertical) {
    const total = list => list.reduce((sum, p) => sum + p.height + 26, -26)
    const height = Math.max(total(inputs), total(outputs), center.height)
    for (const list of [inputs, outputs, [center]]) {
      let y = (height - total(list)) / 2
      for (const p of list.sort(sortY)) {
        p.y = y
        y += p.height + 26
      }
    }
    for (const [list, label] of [[inputs, 'Upstream'], [outputs, 'Downstream']]) {
      if (list.length) list[0].heading = { label, count: list.length, offset: list[0].y + 34 }
    }
    center.heading = { label: 'Focus', offset: center.y + 34 }
  }
  return { positions, lanes, cycles }
}

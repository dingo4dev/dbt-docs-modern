import { headerHeight, dimensions, isFan, stackedHeader, traceRowHeight } from './lineage'
import { kindName } from '../lib/project'

export function layoutRequest(graph, origin, layout, scope, narrow, toggles) {
  if (graph.trace) {
    // SQL stays on the main thread. Dagre only places resources.
    return {
      nodes: graph.items.map(item => dimensions(item, 'all', narrow)),
      edges: graph.edges.map(({ source, target }) => ({ source, target })),
      origin, vertical: false, compact: false, fan: false, stacked: narrow,
    }
  }
  const fan = scope === 'direct' && isFan(graph, origin)
  const compact = !!(narrow && fan && layout === 'horizontal' && graph.items.length <= 7 &&
    graph.edges.filter(e => e.target === origin).length <= 2 && graph.edges.filter(e => e.source === origin).length <= 4)
  const vertical = compact || layout === 'vertical'
  const nodes = graph.items.map(item => {
    const defaultExpanded = item.id === origin && scope === 'direct' && !compact
    return dimensions(item, toggles.get(item.id) ?? defaultExpanded, compact && !toggles.get(item.id))
  })
  return { nodes, edges: graph.edges, origin, vertical, compact, fan }
}

export function toFlow(graph, request, result, offsets, orthogonal) {
  const { vertical, origin, compact, stacked } = request
  const nodes = result.positions.map((p, index) => {
    const offset = offsets.get(p.id)
    const resource = graph.items[index]
    const item = !graph.trace && resource.graphColumns ? { ...resource, columns: resource.graphColumns } : resource
    const heading = p.heading?.label === 'Focus' ? { ...p.heading, label: kindName(item.kind) } : p.heading
    return {
      id: p.id, type: 'resource', width: p.width, height: p.height,
      measured: { width: p.width, height: p.height }, handles: [],
      position: { x: p.x + (offset?.x || 0), y: p.y + (offset?.y || 0) },
      ariaLabel: item.title + ', ' + kindName(item.kind), connectable: false, deletable: false,
      sourcePosition: vertical ? 'bottom' : 'right', targetPosition: vertical ? 'top' : 'left',
      data: {
        item, heading, compact, vertical, origin: item.id === origin, base: { x: p.x, y: p.y },
        expanded: p.height > headerHeight, full: request.nodes[index].full, ports: [], bypass: p.bypass,
        selectedField: graph.trace?.id === item.id ? graph.trace.name : null, stacked, side: p.side,
      },
    }
  })
  const byId = new Map(nodes.map(n => [n.id, n]))
  const inputs = new Map(), outputs = new Map()
  const edges = graph.edges.map(({ source, target, from, to }, i) => {
    if (!inputs.has(target)) inputs.set(target, [])
    if (!outputs.has(source)) outputs.set(source, [])
    const edge = {
      id: 'link-' + i, source, target, type: 'wire', selectable: false, focusable: false, deletable: false,
      data: { vertical, orthogonal, lanes: result.lanes[i], from, to,
        side: byId.get(source).data.side, lane: Math.min(2, outputs.get(source).length),
        bypass: byId.get(source).data.bypass || byId.get(target).data.bypass },
    }
    inputs.get(target).push(edge)
    outputs.get(source).push(edge)
    return edge
  })
  function ports(node, links, type) {
    if (!links?.length) return
    const axis = vertical ? 'x' : 'y'
    const opposite = type === 'source' ? 'target' : 'source'
    const columnKey = type === 'source' ? 'from' : 'to'
    const count = links.length > 5 ? 1 : links.length
    if (!graph.trace && count > 1) links.sort((a, b) => byId.get(a[opposite]).position[axis] - byId.get(b[opposite]).position[axis])
    const seen = new Map()
    const columns = graph.trace && new Map(node.data.item.columns.map((col, i) => [col.name, i]))
    links.forEach((link, i) => {
      const position = link.data.side || node[type + 'Position']
      const row = columns && columns.get(link.data[columnKey])
      const key = columns ? position + row : (count === 1 ? 0 : i)
      const id = seen.get(key) || type + seen.size
      link[type + 'Handle'] = id
      if (seen.has(key)) return
      seen.set(key, id)
      const offset = (i - (count - 1) / 2) * (vertical ? 18 : 12)
      const port = { type, id, position }
      const x = vertical ? node.width / 2 + offset : position === 'right' ? node.width : 0
      const y = columns ? (stacked ? stackedHeader : headerHeight) + 6 + (row + .5) * traceRowHeight
        : vertical ? type === 'source' ? node.height : 0 : headerHeight / 2 + offset
      // Give Vue Flow the same 7px handle geometry we paint. Without it, all
      // off-screen cards must mount and be measured on the first zoom in.
      node.handles.push({ ...port, x: x - 3.5, y: y - 3.5, width: 7, height: 7 })
      node.data.ports.push({ ...port, style: vertical ? { left: x + 'px' } : { top: y + 'px' } })
    })
  }
  for (const n of nodes) {
    ports(n, inputs.get(n.id), 'target')
    ports(n, outputs.get(n.id), 'source')
  }
  return { nodes, edges }
}

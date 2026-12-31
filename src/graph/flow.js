import { headerHeight, dimensions, expandedLimit, isFan, rowHeight, stackedHeader, stackedRowHeight, traceRowHeight } from './lineage'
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
  const fan = !graph.preview && scope === 'direct' && isFan(graph, origin)
  const compact = !!(narrow && fan && layout === 'horizontal' && graph.items.length <= 7 &&
    graph.edges.filter(e => e.target === origin).length <= 2 && graph.edges.filter(e => e.source === origin).length <= 4)
  const stacked = !!graph.preview && (narrow || layout === 'vertical')
  const vertical = !stacked && (compact || layout === 'vertical')
  const nodes = graph.items.map(item => {
    if (item.previewing) {
      const full = item.matchedOnly || (item.id === graph.preview.id && graph.preview.full)
      const node = dimensions(item, full ? 'all' : true, stacked && item.matchedOnly)
      if ((item.id !== graph.preview.id || item.matchedOnly) && !stacked) {
        const length = Math.max(item.title.length, ...item.graphColumns.map(c => c.name.length))
        node.width = Math.min(296, Math.max(202, length * 8 + 96))
      }
      node.linked = true
      return node
    }
    const defaultExpanded = item.id === origin && scope === 'direct' && !compact
    return dimensions(item, toggles.get(item.id) ?? defaultExpanded, compact && !toggles.get(item.id))
  })
  const edges = graph.preview ? graph.edges.map(({ source, target }) => ({ source, target })) : graph.edges
  return { nodes, edges, origin, vertical, compact, fan, stacked, preview: !!graph.preview }
}

// Wide cards keep a pinned column visible at the top or bottom while
// scrolling. Move its handles as well, without scheduling another layout.
export function scrolledNode(node, scroll) {
  if (node.data.scroll === scroll) return node
  const ports = [...node.data.ports]
  const handles = node.handles.map((handle, index) => {
    if (handle.row === undefined) return handle
    const offset = Math.max(0, Math.min((expandedLimit - 1) * rowHeight, handle.row * rowHeight - scroll))
    const center = headerHeight + 6 + rowHeight / 2 + offset
    ports[index] = { ...ports[index], style: { top: center + 'px' } }
    return { ...handle, y: center - handle.height / 2 }
  })
  return { ...node, handles, data: { ...node.data, ports, scroll } }
}

export function toFlow(graph, request, result, offsets, orthogonal, scrolls) {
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
        selectedField: graph.trace?.id === item.id ? graph.trace.name : null,
        stacked: stacked && (!!graph.trace || item.matchedOnly), side: p.side,
        scroll: 0,
      },
    }
  })
  const byId = new Map(nodes.map(n => [n.id, n]))
  const inputs = new Map(), outputs = new Map()
  const edges = graph.edges.map(({ source, target, from, to, inferred }, i) => {
    if (!inputs.has(target)) inputs.set(target, [])
    if (!outputs.has(source)) outputs.set(source, [])
    const edge = {
      id: 'link-' + i, source, target, type: 'wire', selectable: false, focusable: false, deletable: false,
      ariaLabel: from === undefined ? undefined : (inferred ? 'Inferred link' : 'SQL link') + ' from ' +
        byId.get(source).data.item.title + '.' + from + ' to ' + byId.get(target).data.item.title + '.' + to,
      data: { vertical, orthogonal, lanes: result.lanes[i], from, to, inferred,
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
    const columns = (graph.trace || node.data.item.previewing) &&
      new Map(node.data.item.columns.map((col, i) => [col.name, i]))
    links.forEach((link, i) => {
      const position = link.data.side || node[type + 'Position']
      const row = columns ? columns.get(link.data[columnKey]) : undefined
      const key = row !== undefined ? position + row : (count === 1 ? position : i)
      const id = seen.get(key) || type + seen.size
      link[type + 'Handle'] = id
      if (seen.has(key)) return
      seen.set(key, id)
      const offset = (i - (count - 1) / 2) * (vertical ? 18 : 12)
      const port = { type, id, position }
      const x = vertical ? node.width / 2 + offset : position === 'right' ? node.width : 0
      const y = row !== undefined ? (node.data.stacked ? stackedHeader : headerHeight) + 6 +
          (row + .5) * (node.data.stacked ? stackedRowHeight : graph.trace ? traceRowHeight : rowHeight)
        : vertical ? type === 'source' ? node.height : 0 : headerHeight / 2 + offset
      // Give Vue Flow the same 7px handle geometry we paint. Without it, all
      // off-screen cards must mount and be measured on the first zoom in.
      node.handles.push({ ...port, row, x: x - 3.5, y: y - 3.5, width: 7, height: 7 })
      node.data.ports.push({ ...port, style: vertical ? { left: x + 'px' } : { top: y + 'px' } })
    })
  }
  for (const [index, n] of nodes.entries()) {
    ports(n, inputs.get(n.id), 'target')
    ports(n, outputs.get(n.id), 'source')
    if (n.data.full && !graph.trace && !n.data.item.matchedOnly) {
      const scroll = scrolls.get(n.id) ?? (graph.preview?.id === n.id ? graph.preview.scroll : 0)
      if (scroll) nodes[index] = scrolledNode(n, scroll)
    }
  }
  return { nodes, edges }
}

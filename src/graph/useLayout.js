import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import LayoutWorker from './layout.worker.js?worker&inline'
import { layoutRequest, toFlow } from './flow'
import { anchoredView, fitBounds } from './lineage'

export function useLayout(ws, stage, graph, origin) {
  const size = shallowRef({ width: 0, height: 0 })
  const minimap = computed(() => size.value.width >= 800 && size.value.height >= 445)
  const narrow = computed(() => size.value.width < 680)
  const nodes = shallowRef([])
  const edges = shallowRef([])
  const viewport = shallowRef({ x: 0, y: 0, zoom: 1 })
  const generation = ref(0)
  const pending = ref(false)
  const error = ref('')
  const cycles = ref(false)
  const headings = ref(true)
  const offsets = new Map()
  const traceOffsets = new Map()
  let resourceView
  const toggles = shallowRef(new Map())
  const api = shallowRef()
  let worker, observer, resizeFrame
  let forceFit = true, anchor

  function bounds() {
    return fitBounds(nodes.value, size.value.width, size.value.height, minimap.value)
  }
  function fit() {
    viewport.value = bounds()
    api.value?.setViewport(viewport.value)
  }
  function init(instance) {
    api.value = instance
    instance.setViewport(viewport.value)
  }
  function toggle(id, value) {
    anchor = id
    toggles.value = new Map(toggles.value).set(id, value)
  }
  function drag({ nodes: moved }) {
    for (const node of moved) {
      const { x, y } = node.data.base
      const positions = graph.value.trace ? traceOffsets : offsets
      positions.set(node.id, { x: node.position.x - x, y: node.position.y - y })
    }
    headings.value = false
  }
  function reset() {
    forceFit = true
    anchor = undefined
    if (graph.value.trace) {
      traceOffsets.clear()
      layout()
      return
    }
    resourceView = null
    offsets.clear()
    headings.value = true
    toggles.value = new Map()
  }

  // Reuse the worker when idle. A new scope must never wait behind an
  // expensive stale layout or accept a late result from that layout.
  function cancel() {
    if (worker) {
      worker.onmessage = worker.onerror = null
      worker.terminate()
      worker = null
    }
  }
  function fail(message) {
    cancel()
    error.value = message || 'The layout worker could not start in this browser.'
    pending.value = false
    nodes.value = []
    edges.value = []
  }
  function layout() {
    if (!size.value.width) return
    const current = graph.value
    if (pending.value) cancel()
    error.value = ''
    cycles.value = false
    if (!current.items.length) {
      nodes.value = []
      edges.value = []
      pending.value = false
      return
    }
    const request = layoutRequest(current, origin.value, ws.layout, ws.scope, narrow.value, toggles.value)
    pending.value = true
    try {
      worker ||= new LayoutWorker()
      worker.onerror = event => fail(event.message)
      worker.onmessage = ({ data }) => {
        if (data.error) return fail(data.error)
        const model = toFlow(current, request, data.result, current.trace ? traceOffsets : offsets, ws.layout === 'orthogonal')
        const { width, height } = size.value
        const retained = !forceFit &&
          anchoredView(nodes.value, model.nodes, viewport.value, width, height, minimap.value, anchor)
        forceFit = false
        anchor = undefined
        cycles.value = data.result.cycles
        api.value = null
        nodes.value = model.nodes
        edges.value = model.edges
        viewport.value = retained || bounds()
        if (!current.trace && resourceView) {
          if (resourceView.width === width && resourceView.height === height) viewport.value = resourceView.viewport
          headings.value = resourceView.headings
          resourceView = null
        }
        generation.value++
        pending.value = false
      }
      worker.postMessage(request)
    } catch (e) { fail(e.message) }
  }
  const ready = computed(() => size.value.width > 0 && size.value.height > 0)
  watch(() => graph.value.trace, trace => {
    if (trace && !resourceView) resourceView = { ...size.value, viewport: viewport.value, headings: headings.value }
    traceOffsets.clear()
    forceFit = true
  })
  watch([() => ws.focus, () => ws.layout, () => ws.scope, narrow], reset)
  watch([graph, toggles, ready, narrow, () => ws.layout], layout, { flush: 'post' })
  onMounted(() => {
    observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (!width || !height) return
      const prev = size.value
      size.value = { width, height }
      if (!prev.width || (Math.abs(width - prev.width) < 2 && Math.abs(height - prev.height) < 2)) return
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => { if (!pending.value && nodes.value.length) fit() })
    })
    observer.observe(stage.value)
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    cancelAnimationFrame(resizeFrame)
    cancel()
  })
  return { nodes, edges, viewport, error, pending, cycles, generation, minimap, headings, api, fit, init, toggle, reset, drag }
}

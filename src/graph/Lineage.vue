<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { VueFlow, BaseEdge, MiniMap } from '@xyflow/vue'
import { useWorkspace } from '../lib/workspace'
import { isTest } from '../lib/project'
import { resourceSelector, scopeSelector } from '../lib/selectors'
import { scopeItems, groupLayers, edgePath, previewGraph } from './lineage'
import { useColumnPreview } from './useColumnPreview'
import { useLayout } from './useLayout'
import ResourceNode from './ResourceNode.vue'
import Overview from './Overview.vue'
import GraphToolbar from './GraphToolbar.vue'
import GraphMenu from './GraphMenu.vue'
import TraceToolbar from './TraceToolbar.vue'
import Inspector from './Inspector.vue'
import ResourceList from '../components/ResourceList.vue'
import Icon from '../components/Icon.vue'
import Modal from '../components/Modal.vue'

const ws = useWorkspace()
const stage = ref()
const trace = ref(null)
const direct = ref(false)
const menu = shallowRef(null)
const { field, pinned, revealed, path, linked, resolve, point, leave, clear } = useColumnPreview(ws, stage, trace, menu)
const traced = computed(() => trace.value && resolve(trace.value, direct.value))
const inferred = computed(() => (traced.value || path.value)?.edges.filter(e => e.inferred) || [])
const evidence = computed(() => traced.value?.edges.filter(e => !e.inferred) || [])
const grouped = computed(() => ws.layout === 'layer')
const subset = computed(() => scopeItems(ws.project, ws.focus, ws.scope, ws.filters, ws.selection))
const resources = computed(() => traced.value || (revealed.value && path.value
  ? previewGraph(subset.value, path.value, field.value) : subset.value))
const graph = computed(() => grouped.value ? groupLayers(subset.value) : resources.value)
const origin = computed(() => grouped.value ? graph.value.lookup.get(ws.focus) : (traced.value?.trace.id ?? ws.focus))
const indexed = computed(() => new Map(graph.value.items.map(r => [r.id, r])))
const picked = ref()
const hovered = ref()
const panel = ref('')
const selected = computed(() => indexed.value.get(picked.value))
const connections = computed(() => {
  const r = selected.value
  const allowed = n => !isTest(n) && (ws.filters.hidden || !n.hidden)
  return [
    ['Upstream', r.up.filter(allowed)], ['Downstream', r.down.filter(allowed)],
    ['Test definitions', r.tests],
  ].filter(([, items]) => items.length)
})

const {
  nodes, edges, pending, error, viewport, generation, cycles,
  minimap, headings, api, init, fit, reset, drag, toggle, scroll,
} = useLayout(ws, stage, graph, origin)

const overview = computed(() => !field.value && !traced.value && nodes.value.length > 300 && viewport.value.zoom < .4)
const empty = []
const flowNodes = computed({
  get: () => overview.value ? empty : nodes.value,
  set: next => { if (!overview.value) nodes.value = next },
})
const flowEdges = computed({
  get: () => overview.value ? empty : edges.value,
  set: next => { if (!overview.value) edges.value = next },
})

watch([() => ws.focus, () => ws.scope, () => ws.selection, grouped], () => {
  clearTrace()
  picked.value = indexed.value.has(origin.value) ? origin.value : null
  hovered.value = null
}, { immediate: true })
watch(() => ws.page, () => { panel.value = ''; hovered.value = null })
watch([() => ws.page, () => ws.dialog, panel, generation], () => { menu.value = null })
watch(indexed, index => {
  // A blank-canvas click deliberately leaves the graph without a selection.
  if (picked.value != null && !index.has(picked.value)) picked.value = index.has(origin.value) ? origin.value : null
  hovered.value = null
})

const highlight = computed(() => traced.value || field.value ? null :
  hovered.value || (ws.scope === 'direct' && picked.value === origin.value ? null : picked.value))
function strong(edge) {
  if (path.value && !traced.value) return edge.data.from !== undefined ||
    (!revealed.value && linked.value.has(edge.source) && linked.value.has(edge.target))
  return !!traced.value || (highlight.value && (edge.source === highlight.value || edge.target === highlight.value))
}
function activate(item, name, event) {
  if (trace.value) follow(item.id, name)
  else point(item, name, event, true)
}
function escape(event) {
  if (event.key !== 'Escape' || ws.page !== 'lineage' || panel.value || ws.dialog ||
    document.querySelector('dialog[open]')) return
  if (trace.value) clearTrace()
  else if (field.value) clear()
  else return
  event.stopImmediatePropagation()
}
onMounted(() => window.addEventListener('keydown', escape))
onBeforeUnmount(() => window.removeEventListener('keydown', escape))
function follow(id, name) {
  if (trace.value?.id === id && trace.value.name === name) return
  trace.value = { id, name, previous: trace.value?.previous ?? picked.value }
  picked.value = id
  hovered.value = null
}
function clearTrace() {
  if (!trace.value) return
  picked.value = trace.value.previous
  trace.value = null
  direct.value = false
  panel.value = ''
}
function focus(id) {
  clearTrace()
  clear()
  ws.center(id)
}
function select(id) {
  if (!trace.value) clear()
  picked.value = id
}
function clearSelection() {
  clearTrace()
  clear()
  picked.value = null
  hovered.value = null
}
function canvasActions(add) {
  if (field.value || traced.value || picked.value) {
    add(pinned.value ? 'Clear pin and highlights' : 'Clear selection', 'close', clearSelection)
    add(null)
  }
  add('Fit graph', 'fit', fit)
  add('Zoom to 100%', 'focus', () => api.value?.zoomTo(1))
  add('Reset layout', 'reset', reset)
  add(null)
  if (traced.value) add('SQL evidence', 'analysis', () => { panel.value = 'evidence' })
  else {
    if (ws.selection) add('Clear selectors', 'filter', () => ws.applySelectors('', ''))
    if (ws.project.items.some(isTest)) add(ws.filters.tests ? 'Hide tests' : 'Show tests', 'test',
      () => { ws.filters.tests = !ws.filters.tests })
  }
  add('View resource list', 'list', () => { panel.value = 'list' })
  add(ws.expanded ? 'Exit fullscreen' : 'Fullscreen', ws.expanded ? 'minimize' : 'maximize',
    () => { ws.expanded = !ws.expanded })
}

function columnActions(add, item, row, event) {
  const name = row.dataset.field
  if (traced.value) {
    if (trace.value.id !== item.id || trace.value.name !== name) {
      add('Trace from here', 'lineage', () => follow(item.id, name))
    }
    add('SQL evidence', 'analysis', () => { panel.value = 'evidence' })
    add('Back to graph', 'back', clearTrace)
  } else {
    const isPinned = pinned.value && field.value.id === item.id && field.value.name === name
    const pin = () => point(item, name, event, true, row)
    if (isPinned) add('Clear pin', 'close', clear)
    else add('Pin lineage', 'focus', pin)
    add('Full trace', 'lineage', () => {
      if (!isPinned) pin()
      follow(item.id, name)
    })
  }
  add('Open docs', 'document', () => ws.docs(item.id))
}

function resourceActions(add, data) {
  const { item } = data
  if (item.members) {
    add('Explore layer', 'layer', () => open(item.id))
    add('Zoom to layer', 'focus', () => showItem(item))
    return
  }
  add('Open docs', 'document', () => ws.docs(item.id))
  if (item.id !== ws.focus || ws.scope !== 'direct' || traced.value) {
    add('Focus here', 'focus', () => focus(item.id))
  }
  if (overview.value) add('Zoom to resource', 'fit', () => showItem(item))
  else if (!item.tracing && !item.previewing && item.columns.length) {
    add(data.expanded ? 'Collapse columns' : 'Expand columns', data.expanded ? 'up' : 'down',
      () => toggle(item.id, !data.expanded))
  }
  const inScope = !traced.value && subset.value.items.some(r => r.id === item.id)
  if (inScope && !isTest(item)) add('Connections', 'lineage', () => { select(item.id); panel.value = 'connections' })
  const selector = inScope && resourceSelector(ws.project, item)
  if (selector) {
    const exclude = ws.selection?.exclude || ''
    const current = scopeSelector(ws)
    add(null)
    if (item.up.length) add('Show upstream', 'left', () => ws.applySelectors('+' + selector, exclude))
    if (item.down.length) add('Show downstream', 'right', () => ws.applySelectors(selector + '+', exclude))
    if (current !== null) add('Exclude from graph', 'minus', () =>
      ws.applySelectors(current, [exclude, selector].filter(Boolean).join(' ')))
  }
}

function openMenu(event) {
  if (!nodes.value.length) return
  const target = event.target
  const node = target.closest('.vue-flow__node')
  const tile = target.closest('[data-resource]') || node?.querySelector('[data-resource]')
  if (!tile && target !== stage.value && !target.closest('.vue-flow__pane, .vue-flow__edge')) return
  const data = tile && nodes.value.find(n => n.id === tile.dataset.resource)?.data
  if (tile && !data) return
  event.preventDefault()
  event.stopPropagation()
  const row = target.closest('[data-field]')
  const opener = (node && target.closest('button')) || node || stage.value
  const box = opener.getBoundingClientRect()
  const keyboard = event.type === 'keydown' || (!event.clientX && !event.clientY && !event.button)
  const actions = []
  const add = (label, icon, run) => actions.push(label ? { label, icon, run } : null)
  if (!data) canvasActions(add)
  else if (row) columnActions(add, data.item, row, event)
  else resourceActions(add, data)
  const title = row ? data.item.title + '.' + row.dataset.field : data?.item.title || 'Lineage'
  menu.value = { title, actions, opener,
    x: keyboard ? box.left + box.width / 2 : event.clientX,
    y: keyboard ? box.top + box.height / 2 : event.clientY }
}
function open(id) {
  if (grouped.value) {
    select(id)
    panel.value = 'members'
  } else ws.docs(id)
}
function keydown(event) {
  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) return openMenu(event)
  if (![' ', 'Enter'].includes(event.key) || event.target.closest('button')) return
  const el = event.target.closest('.vue-flow__node')
  if (!el) return
  event.preventDefault()
  event.stopPropagation()
  const id = el.querySelector('[data-resource]')?.dataset.resource
  if (!id) return
  if (event.key === 'Enter' && picked.value === id) open(id)
  else select(id)
}
function showItem(item) {
  const id = grouped.value && !item.members ? graph.value.lookup.get(item.id) : item.id
  select(id)
  panel.value = ''
  const n = nodes.value.find(n => n.id === id)
  if (n) api.value?.setCenter(n.position.x + n.width / 2, n.position.y + n.height / 2,
    { zoom: Math.max(viewport.value.zoom, .98) })
}
function miniColor(node) {
  if (node.data.item.excluded) return 'var(--wire)'
  if (path.value && !trace.value) return linked.value.has(node.id) ? 'var(--amber)' : 'var(--edge)'
  if (node.id === picked.value) return 'var(--amber)'
  return 'var(--edge)'
}
function restore() {
  if (ws.selection) {
    ws.applySelectors('', '')
    return
  }
  ws.clearFilters()
  const r = ws.project.byId.get(ws.focus)
  if (r?.hidden) ws.filters.hidden = true
  if (r && isTest(r)) ws.filters.tests = true
  reset()
}
</script>

<template>
  <section :class="$style.graph" aria-label="Lineage workspace">
    <TraceToolbar v-if="traced" v-model:direct="direct" :column="traced.trace" @back="clearTrace" @evidence="panel = 'evidence'" />
    <GraphToolbar v-else :compact="!!nodes[0]?.data.compact" @list="panel = 'list'" />
    <section ref="stage" :class="$style.stage" :aria-busy="pending" tabindex="0" aria-label="Lineage canvas"
             @keydown.capture="keydown" @contextmenu.capture="openMenu">
      <svg width="0" height="0" aria-hidden="true" :class="$style.defs">
        <defs>
          <marker v-for="tone in ['wire', 'amber']" :id="'end-' + tone" :key="tone" viewBox="0 0 9 8"
                  refX="9" refY="4" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0L9 4 0 8Z" :fill="'var(--' + tone + ')'" />
          </marker>
        </defs>
      </svg>
      <VueFlow v-if="nodes.length" :key="generation" v-model:nodes="flowNodes" v-model:edges="flowEdges"
               :default-viewport="viewport" :min-zoom=".005" :max-zoom="3.5" :color-mode="ws.dark ? 'dark' : 'light'"
               :nodes-connectable="false" :delete-key-code="null" :edges-focusable="false"
               :select-nodes-on-drag="false" :pan-on-drag="[0, 1]" :zoom-on-double-click="false" :only-render-visible-elements="nodes.length > 300"
               @init="init" @viewport-change="viewport = $event" @node-drag-stop="drag"
               @node-click="select($event.node.id)" @node-double-click="open($event.node.id)"
               @node-mouse-move="hovered = $event.node.id" @node-mouse-leave="hovered = null"
               @pane-click="clearSelection">
        <template #zoom-pane>
          <Overview v-if="overview" :nodes="nodes" :edges="edges" :selected="picked"
                    :labels="viewport.zoom > .22" @inspect="showItem" />
        </template>
        <template #node-resource="{ id, data }">
          <ResourceNode :data="data" :chosen="picked === id" :emphasis="hovered === id && !field"
                        :linked="!traced ? linked.get(id) : null" :pinned="!traced && pinned && field.id === id ? field.name : ''"
                        :inferred="inferred" :headings="headings"
                        @toggle="toggle(id, $event)" @scroll="scroll(id, $event)"
                        @preview="(name, event) => point(data.item, name, event)" @leave="leave(id, $event)"
                        @trace="(name, event) => activate(data.item, name, event)" />
        </template>
        <template #edge-wire="edge">
          <BaseEdge :id="edge.id" :path="edgePath(edge)" :interaction-width="0"
                    :marker-end="strong(edge) ? 'url(#end-amber)' : 'url(#end-wire)'"
                    :data-column-link="edge.data.from !== undefined || undefined"
                    :data-inferred="edge.data.inferred || undefined"
                    :label="edge.data.inferred && !edge.data.side ? 'Inferred' : undefined"
                    :label-x="(edge.sourceX + edge.targetX) / 2" :label-y="(edge.sourceY + edge.targetY) / 2"
                    :label-show-bg="true" :label-bg-padding="[5, 3]"
                    :label-style="{ fill: 'var(--accent)', fontWeight: 600 }" :label-bg-style="{ fill: 'var(--paper)' }"
                    :style="{ stroke: strong(edge) ? 'var(--amber)' : 'var(--wire)', strokeWidth: strong(edge) ? 2.3 : 1.55,
                              strokeDasharray: edge.data.inferred ? '1 6' : undefined, strokeLinecap: 'round',
                              strokeLinejoin: 'round', opacity: strong(edge) ? 1 : field ? .28 : highlight ? .64 : 1 }" />
        </template>
        <MiniMap v-if="minimap && !overview" pannable zoomable :width="134" :height="75" :node-color="miniColor"
                 :node-border-radius="5" bg-color="var(--paper)" mask-color="color-mix(in srgb, var(--line) 62%, transparent)" />
      </VueFlow>
      <div v-if="nodes.length" :class="$style.controls" role="group" aria-label="Graph controls">
        <button aria-label="Zoom out" title="Zoom out" @click="api?.zoomOut()"><Icon name="minus" :size="17" /></button>
        <button aria-label="Zoom to 100%" title="Zoom to 100%" @click="api?.zoomTo(1)">{{ Math.round(viewport.zoom * 100) }}%</button>
        <button aria-label="Zoom in" title="Zoom in" @click="api?.zoomIn()"><Icon name="plus" :size="17" /></button>
        <button aria-label="Fit graph" title="Fit graph" @click="fit"><Icon name="fit" :size="18" /></button>
        <button aria-label="Reset layout" title="Reset layout" @click="reset"><Icon name="reset" :size="16" /></button>
        <button :aria-label="ws.expanded ? 'Exit fullscreen' : 'Fullscreen'" :title="ws.expanded ? 'Exit fullscreen' : 'Fullscreen'"
                @click="ws.expanded = !ws.expanded"><Icon :name="ws.expanded ? 'minimize' : 'maximize'" /></button>
      </div>
      <output v-if="nodes.length" :class="$style.counts" role="status">
        <template v-if="grouped">{{ graph.items.length }} layers · </template>
        {{ resources.items.length }} {{ resources.items.length === 1 ? 'resource' : 'resources' }} ·
        {{ resources.edges.length }} {{ traced ? 'column ' : '' }}{{ resources.edges.length === 1 ? 'link' : 'links' }}
        <template v-if="traced && inferred.length"> · {{ inferred.length }} inferred</template>
      </output>
      <span v-if="overview" :class="$style.guide">Select a resource to zoom in</span>
      <span v-if="nodes.length === 1 && !pending" :class="$style.hint">
        {{ traced ? 'No SQL column links found with the current filters' : 'No other resources in this view' }}
      </span>
      <div v-if="pending" :class="$style.loading" role="status">Arranging graph…</div>
      <button v-else-if="cycles" :class="$style.warning" @click="panel = 'list'"><Icon name="alert" />
        {{ grouped ? 'Links run both ways between layers' : 'Dependency cycle detected' }} · View list
      </button>
      <div v-else-if="!nodes.length" :class="$style.empty">
        <Icon :name="error ? 'alert' : 'filter'" :size="24" />
        <h2>{{ error ? 'Unable to arrange the graph' : ws.selection ? 'No resources match this selection' : 'No resources match your filters' }}</h2>
        <p v-if="error">{{ error }}</p>
        <p v-else-if="ws.selection">Edit the selectors or check which resource types are visible.</p>
        <button class="btn outline" @click="restore">{{ error ? 'Try again' : ws.selection ? 'Restore previous scope' : 'Reset filters' }}</button>
        <button v-if="error" class="btn" @click="panel = 'list'">Browse resources</button>
      </div>
    </section>
    <GraphMenu v-if="menu" :menu="menu" @close="menu = null" />
    <Inspector :item="selected" :preview="!traced ? path : null" :pinned="pinned" :inferred-count="inferred.length"
               @clear="clear" @trace="follow(field.id, field.name)" @focus="focus" @members="panel = 'members'"
               @list="panel = 'list'" @connections="panel = 'connections'" />
    <Modal v-if="panel === 'evidence' && traced" title="Column lineage · SQL evidence" wide @close="panel = ''">
      <section :class="$style.list">
        <p>Links follow SQL expressions that produce a column. Filters, joins and unsupported expressions can leave gaps.</p>
        <p v-if="!evidence.length">No matching SQL projection was found.</p>
        <section v-for="(edge, i) in evidence" :key="i" :class="$style.evidence">
          <h3>{{ indexed.get(edge.source).title }}.{{ edge.from }} → {{ indexed.get(edge.target).title }}.{{ edge.to }}</h3>
          <small class="muted">{{ edge.compiled ? 'Compiled SQL' : 'Source SQL' }} · {{ indexed.get(edge.target).title }}</small>
          <pre><code>{{ edge.expression }}</code></pre>
        </section>
        <section v-if="inferred.length">
          <h3>Inferred matches</h3>
          <p>These columns share a name across a direct dependency. SQL could not confirm the connection.</p>
          <p v-for="(edge, i) in inferred" :key="i" class="mono" :class="$style.evidence">
            {{ indexed.get(edge.source).title }}.{{ edge.from }} → {{ indexed.get(edge.target).title }}.{{ edge.to }}
          </p>
        </section>
      </section>
    </Modal>
    <Modal v-else-if="panel" :title="panel === 'list' ? 'Visible resources' : selected?.title || 'Connections'" @close="panel = ''">
      <div :class="$style.list">
        <template v-if="panel === 'connections' && selected">
          <p v-if="!connections.length">No direct connections among visible resources.</p>
          <section v-for="[label, items] in connections" :key="label">
            <h3>{{ label }} · {{ items.length }}</h3>
            <ResourceList :items="items" action="focus" @navigate="panel = ''" />
          </section>
        </template>
        <template v-else-if="panel === 'members' && selected">
          <p>Select a resource to focus the graph.</p>
          <ResourceList :items="selected.members" action="focus" :searchable="selected.members.length > 10" @navigate="panel = ''" />
        </template>
        <ResourceList v-else :items="resources.items" :action="error ? 'docs' : 'inspect'" searchable @select="showItem" />
      </div>
    </Modal>
  </section>
</template>

<style module>
.graph { display: flex; flex-direction: column; min-height: 0; background: var(--paper); }
.stage {
  position: relative; isolation: isolate; overflow: hidden; flex: 1; min-height: 0;
  background-color: var(--canvas); background-image: radial-gradient(var(--dot) .8px,transparent .92px); background-size: 16px 16px;
}
.defs { position: absolute; }
.stage :global(.vue-flow) { background-color: transparent; --xy-background-color: transparent; }
.stage :global(.vue-flow__node-resource) { border-radius: var(--round); color: var(--ink); }
.stage :global(.vue-flow__node-resource:focus-visible) { outline: 2px solid var(--amber); outline-offset: 5px; }
.stage :global(.vue-flow__attribution) { font-size: 10px; color: var(--soft); background: var(--paper); }
.stage :global(.vue-flow__attribution a) { color: inherit; }
.stage :global(.vue-flow__minimap) { overflow: hidden; border: 1px solid var(--line); border-radius: 7px; box-shadow: var(--small-shadow); }
.controls {
  position: absolute; bottom: 16px; left: 18px; display: flex; gap: 1px; color: var(--ink);
  background: var(--paper); border: 1px solid var(--line); border-radius: 8px;
  box-shadow: var(--small-shadow); padding: 3px; z-index: 6;
}
.controls button {
  display: flex; align-items: center; justify-content: center; border-radius: 4px;
  font: 12px var(--mono); height: 32px; min-width: 34px; padding: 0 5px;
}
.controls button:hover { background: var(--subtle); }
.controls button:nth-child(2) { min-width: 50px; }
.controls button:nth-child(4) { border-left: 1px solid var(--line); border-radius: 0 4px 4px 0; }
.counts, .hint, .loading, .warning {
  position: absolute; font-size: 12px; line-height: 1.3; background: var(--canvas);
  padding: 3px 6px; color: var(--soft); z-index: 5; border-radius: 4px;
}
.counts { left: 266px; bottom: 25px; pointer-events: none; font-variant-numeric: tabular-nums; }
.hint { bottom: 18%; }
.guide { position: absolute; left: 14px; top: 6px; color: var(--soft); background: var(--canvas); padding: 3px 5px; font-size: 12px; pointer-events: none; }
.loading, .hint, .warning { left: 50%; transform: translateX(-50%); text-align: center; width: max-content; max-width: 95%; }
.loading, .warning { top: 6px; display: flex; gap: 7px; color: var(--accent); }
.empty { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 12px; text-align: center; }
.empty p, .list p { color: var(--soft); font-size: .9rem; margin-bottom: 10px; }
.list { padding: 16px 20px 20px; }
.list section + section { margin-top: 22px; }
.list h3 { margin-bottom: 6px; color: var(--accent); }
.evidence { overflow-wrap: anywhere; }
.evidence h3 { font-family: var(--mono); }
.evidence pre { margin-top: var(--size-1); padding: var(--size-2); background: var(--canvas); border-radius: var(--round); white-space: pre-wrap; font-size: .85rem; }
@media (max-width:700px) {
  .controls { left: 10px; bottom: 11px; }
  .counts { font-size: 11px; left: auto; right: 6px; bottom: auto; top: 3px; }
  .loading, .warning { top: 23px; }
}
@media (pointer: coarse) {
  .controls { bottom: 8px; }
  .controls button { min-width: 44px; height: 44px; }
}
@media (pointer: coarse) and (min-width:701px) { .counts { left: 313px; } }
@media (max-height: 500px) {
  .graph { overflow-y: auto; }
  .stage { min-height: 290px; }
}
</style>

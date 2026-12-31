<script setup>
import { computed } from 'vue'
import { edgePath } from './lineage'
import { isTest } from '../lib/project'

// At project scale a card can be only a few pixels tall. Render one SVG inside
// Vue Flow's transformed viewport instead of mounting thousands of controls.
// Picking a resource zooms into the regular, draggable detail view.
const props = defineProps({ nodes: Array, edges: Array, selected: String, labels: Boolean })
const emit = defineEmits(['inspect'])
const geometry = computed(() => {
  const portals = new Map()
  for (const node of props.nodes) {
    const { x, y } = node.position
    const endpoints = new Map()
    for (const port of node.handles) {
      endpoints.set(port.id, [x + port.x + port.width / 2, y + port.y + port.height / 2])
    }
    portals.set(node.id, endpoints)
  }
  return props.edges.map(edge => {
    const [sourceX, sourceY] = portals.get(edge.source).get(edge.sourceHandle)
    const [targetX, targetY] = portals.get(edge.target).get(edge.targetHandle)
    return { ...edge, path: edgePath({ sourceX, sourceY, targetX, targetY, data: edge.data }) }
  })
})
</script>

<template>
  <svg :class="$style.map" width="1" height="1" aria-label="Project overview">
    <path v-for="e in geometry" :key="e.id" :d="e.path" class="vue-flow__edge-path"
          :class="(selected === e.source || selected === e.target) && $style.active" marker-end="url(#end-wire)" />
    <g v-for="n in nodes" :key="n.id" :transform="'translate(' + n.position.x + ' ' + n.position.y + ')'"
       :data-resource="n.id" :data-kind="n.data.item.kind" :data-selected="n.id === selected"
       :class="isTest(n.data.item) && $style.test" @click.stop="emit('inspect', n.data.item)">
      <title>{{ n.data.item.title }}</title>
      <rect :width="n.width" :height="n.height" rx="8" />
      <text v-if="labels" x="12" y="42">{{ n.data.item.name.slice(0, 16) }}</text>
    </g>
  </svg>
</template>

<style module>
.map { position: absolute; top: 0; left: 0; overflow: visible; pointer-events: none; }
.map path { fill: none; stroke: var(--wire); stroke-width: 4; }
.map path.active { stroke: var(--amber); stroke-width: 7; }
.map g { pointer-events: all; cursor: zoom-in; }
.map rect { fill: var(--paper); stroke: var(--wire); stroke-width: 4; }
.map g:hover rect, .map [data-selected="true"] rect { stroke: var(--amber); fill: var(--tint); stroke-width: 10; }
.map g.test rect { stroke: var(--violet); stroke-dasharray: 18 10; fill: color-mix(in srgb, var(--violet) 12%, var(--paper)); }
.map text { fill: var(--ink); font: 20px var(--mono); pointer-events: none; }
</style>

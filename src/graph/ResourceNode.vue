<script setup>
import { computed } from 'vue'
import { Handle } from '@xyflow/vue'
import Icon from '../components/Icon.vue'
import { expandedLimit, fieldLimit, rowHeight, stackedHeader, traceRowHeight } from './lineage'
import { isTest, kindName } from '../lib/project'

const props = defineProps({ data: Object, chosen: Boolean, emphasis: Boolean, faded: Boolean, headings: Boolean })
const emit = defineEmits(['toggle', 'trace'])
const item = computed(() => props.data.item)
const fields = computed(() => props.data.full ? item.value.columns : item.value.columns.slice(0, fieldLimit))
const scrolling = computed(() => !item.value.tracing && fields.value.length > expandedLimit)
const label = computed(() => {
  const r = item.value
  if (r.members) return r.members.length + (r.members.length === 1 ? ' resource' : ' resources')
  if (r.kind === 'model') return r.mat || 'model'
  if (isTest(r)) return r.testName || kindName(r.kind)
  return kindName(r.kind)
})
function symbol(type) {
  if (!type) return '?'
  if (/date|time/i.test(type)) return 'date'
  if (/int|num|float|money|decimal|double|real/i.test(type)) return '#'
  if (/bool/i.test(type)) return 'T/F'
  if (/char|text|string/i.test(type)) return 'Aa'
  return '◇'
}
</script>

<template>
  <div :class="[$style.tile, { [$style.chosen]: chosen, [$style.emphasis]: emphasis, [$style.dim]: faded,
                              [$style.expanded]: data.expanded, [$style.compact]: data.compact }]"
       :data-resource="item.id" :data-kind="item.kind" :data-selected="chosen">
    <div v-if="data.heading && headings" :class="$style.heading" :style="{ top: -data.heading.offset + 'px' }" aria-hidden="true">
      {{ data.heading.label }} <span>{{ data.heading.count }}</span>
    </div>
    <Handle v-for="port in data.ports" :key="port.id" v-bind="port" :is-connectable="false" :class="$style.port" />
    <div :class="$style.head" :style="data.stacked && { height: stackedHeader - 2 + 'px' }">
      <div v-if="!data.stacked" :class="$style.meta">
        <Icon v-if="!data.expanded" :name="['view','ephemeral'].includes(item.mat) ? item.mat : item.kind"
              class="type-icon" :data-kind="item.kind" :size="15" />
        <span class="ellipsis">{{ label }}</span>
        <span v-if="item.tracing">· {{ item.columns.length }} in trace</span>
        <span v-else-if="data.expanded">· {{ item.columns.length }} {{ item.columns.length === 1 ? 'column' : 'columns' }}</span>
        <Icon v-if="chosen" name="check" :size="14" />
        <Icon v-else-if="data.origin" name="focus" :size="14" />
      </div>
      <strong class="ellipsis" :title="item.title"><template v-if="data.compact">
        <template v-for="(part, i) in item.title.split(/(?<=[_.])/)" :key="i"><wbr v-if="i">{{ part }}</template>
      </template><template v-else>{{ item.title }}</template></strong>
      <button v-if="item.columns.length && !item.tracing" class="nodrag nopan" :class="$style.disclose"
              :aria-label="(data.expanded ? 'Collapse' : 'Expand') + ' columns for ' + item.title"
              :aria-expanded="data.expanded" :title="data.expanded ? 'Collapse columns' : 'Expand columns'"
              @click.stop="emit('toggle', !data.expanded)" @dblclick.stop @keydown.stop>
        <Icon :name="data.expanded ? 'up' : 'down'" :size="14" />
      </button>
    </div>
    <div v-if="data.expanded" :class="$style.columns">
      <div :class="scrolling && 'nodrag nopan nowheel'"
           :style="{ maxHeight: scrolling ? expandedLimit * rowHeight + 'px' : null, overflow: scrolling ? 'auto' : null,
                     '--row-height': (item.tracing ? traceRowHeight : rowHeight) + 'px' }">
        <button v-for="(col, i) in fields" :key="i" class="nodrag nopan" :class="$style.column"
                :data-field="col.name" :aria-pressed="data.selectedField === col.name"
                :aria-label="'Trace ' + item.title + '.' + col.name"
                :title="'Trace ' + col.name + (col.type ? ' · ' + col.type : '') + (col.inferred ? ' · From SQL' : '')"
                @click.stop="emit('trace', col.name)" @dblclick.stop @keydown.stop>
          <Icon v-if="symbol(col.type) === 'date'" name="date" :size="14" />
          <span v-else :class="$style.symbol">{{ symbol(col.type) }}</span>
          <span class="ellipsis">{{ col.name }}</span>
          <small v-if="col.inferred">SQL</small>
          <Icon name="lineage" :class="$style.trace" :size="14" />
        </button>
      </div>
      <button v-if="!item.tracing && item.columns.length > fieldLimit" class="nodrag nopan" :class="$style.more"
              :aria-expanded="data.full" @click.stop="emit('toggle', data.full ? true : 'all')" @dblclick.stop @keydown.stop>
        {{ data.full ? 'Show fewer columns' : 'View all ' + item.columns.length + ' columns' }}
        <Icon :name="data.full ? 'up' : 'down'" :size="14" />
      </button>
    </div>
  </div>
</template>

<style module>
.tile {
  color: var(--ink); width: 100%; height: 100%; background: var(--paper);
  border: 1px solid var(--edge); border-radius: var(--round); box-shadow: 0 1px 2px #211c1110;
  transition: border-color var(--motion), opacity var(--motion);
}
.chosen { border-color: var(--amber); box-shadow: 0 0 0 1px var(--amber); }
.emphasis, .tile:hover { border-color: var(--amber); }
.heading {
  pointer-events: none; width: 100%; display: flex; justify-content: center; gap: 8px;
  position: absolute; left: 0; color: var(--soft); font-size: 11px; line-height: 16px;
  font-weight: 660; text-transform: uppercase; letter-spacing: .1em;
}
.heading span { font-family: var(--mono); font-weight: 500; }
.head {
  height: 66px; position: relative; border-radius: 5px; display: flex; align-items: flex-start;
  flex-direction: column; justify-content: center; gap: 5px; padding: 7px 13px;
}
.head:has(button) { padding-right: 32px; }
.chosen .head { background: var(--tint); }
.head strong { font: 600 14px/1.2 var(--mono); letter-spacing: -.025em; width: 100%; }
.meta { display: flex; align-items: center; gap: 6px; color: var(--soft); font-size: 12px; font-weight: 500; width: 100%; white-space: nowrap; }
.meta > span:first-of-type::first-letter { text-transform: uppercase; }
.chosen .meta, .chosen .meta svg { color: var(--accent); }
.disclose {
  display: grid; place-content: center; width: 27px; height: 29px; position: absolute;
  right: 5px; top: 18px; border-radius: var(--round); color: var(--soft);
}
.disclose:hover { background: var(--hover); color: var(--ink); }
.expanded .head { flex-direction: column-reverse; border-radius: 5px 5px 0 0; }
.expanded .head strong { font-size: 16px; }
.columns { padding: 6px 0; border-top: 1px solid var(--line); }
.column { display: flex; align-items: center; width: 100%; gap: 9px; height: var(--row-height); padding: 0 14px; font: 12.5px var(--mono); }
.column:hover, .column:focus-visible, .column[aria-pressed="true"] { background: var(--tint); color: var(--accent); }
.column:focus-visible { outline-offset: -2px; }
.column small { font: 10px var(--sans); color: var(--quiet); }
.column .trace { margin-left: auto; opacity: .32; }
.column:is(:hover,:focus-visible,[aria-pressed="true"]) .trace { opacity: 1; color: var(--accent); }
.column svg, .symbol { width: 16px; flex-shrink: 0; color: var(--soft); text-align: center; font-size: 11px; }
.more { display: flex; align-items: center; gap: 6px; width: 100%; height: 34px; color: var(--accent); font-size: 12px; padding-inline: 15px; }
.more:hover { background: var(--subtle); }
.tile .port { width: 7px; height: 7px; border: 1.4px solid var(--wire); background: var(--paper); pointer-events: none; }
.chosen .port, .emphasis .port { border-color: var(--amber); }
.compact:not(.expanded) .head strong { font-size: 12.5px; }
.compact .head { padding-left: 9px; padding-right: 9px; }
.compact .head:has(button) { padding-right: 29px; }
.compact:not(.expanded) .head strong { white-space: normal; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.dim { opacity: .85; }
@media (pointer: coarse) {
  .disclose { width: 44px; height: 44px; top: 10px; right: 0; }
}
</style>

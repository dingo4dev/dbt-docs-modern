<script setup>
import { computed, ref } from 'vue'
import { useWorkspace } from '../lib/workspace'
import { kindName, searchItems, visible } from '../lib/project'
import Modal from './Modal.vue'
import Icon from './Icon.vue'

const props = defineProps({ focusMode: Boolean })
const emit = defineEmits(['close'])
const ws = useWorkspace()
const query = ref('')
const active = ref(0)
const list = ref()
const matches = computed(() => {
  if (query.value.trim()) return searchItems(ws.project.items, query.value)
  const ids = [...new Set([...ws.recent, ...ws.stars])]
  return [...ids.map(id => ws.project.byId.get(id)).filter(Boolean),
    ...ws.project.items.filter(r => visible(r) && !ids.includes(r.id))]
})
function open(item, graph) {
  if (!item) return
  if (graph) ws.center(item.id)
  else ws.docs(item.id)
  emit('close')
}
function move(delta) {
  const count = Math.min(80, matches.value.length)
  if (!count) return
  active.value = (active.value + delta + count) % count
  list.value.children[active.value]?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <Modal :title="focusMode ? 'Focus on a resource' : 'Find a resource'" wide @close="emit('close')">
    <div :class="$style.input">
      <Icon name="search" :size="19" />
      <input v-model="query" data-autofocus type="search" placeholder="Name, column, schema, tag or description"
             aria-label="Search resources" @input="active = 0" @keydown.down.prevent="move(1)"
             @keydown.up.prevent="move(-1)" @keydown.enter.prevent="open(matches[active], props.focusMode || $event.shiftKey)">
    </div>
    <div ref="list" :class="$style.matches">
      <div v-for="(item, i) in matches.slice(0, 80)" :key="item.id" :class="[$style.match, i === active && $style.active]">
        <button :class="$style.main" @click="open(item, focusMode)">
          <Icon :name="item.kind" class="type-icon" :data-kind="item.kind" :size="18" />
          <span><strong>{{ item.title }}</strong>
            <small>{{ kindName(item.kind) }} · {{ item.path || item.id }}{{ item.hidden ? ' · Hidden' : '' }}</small></span>
          <Icon v-if="ws.stars.includes(item.id)" name="star" filled />
          <Icon v-else-if="!query && ws.recent.includes(item.id)" name="clock" />
        </button>
        <button v-if="!focusMode" class="btn icon" :aria-label="'Show lineage for ' + item.title"
                title="Show lineage" @click="open(item, true)"><Icon name="lineage" /></button>
      </div>
      <p v-if="!matches.length">No resources found.</p>
    </div>
    <footer :class="$style.help" aria-live="polite">
      <span v-if="matches[active]" class="sr">{{ matches[active].title }}, {{ kindName(matches[active].kind) }}</span>
      <span>{{ matches.length > 80 ? 'First 80 of ' + matches.length : matches.length }} resources</span>
      <span>{{ focusMode ? 'Enter to focus' : 'Enter for docs · Shift + Enter for lineage' }}</span>
    </footer>
  </Modal>
</template>

<style module>
.input { display: flex; align-items: center; gap: var(--size-2); padding: 8px 20px; color: var(--soft); }
.input input { border: 0; flex: 1; color: var(--ink); }
.matches { padding: 5px 9px; max-height: 49dvh; overflow: auto; border-top: 1px solid var(--line); }
.matches p { padding: 16px; color: var(--soft); }
.match { display: flex; align-items: center; border-radius: 6px; padding-right: 6px; }
.match:hover { background: var(--canvas); }
.match.active, .match:focus-within { background: var(--tint); }
.main { flex: 1; min-width: 0; padding: 9px 10px; display: flex; align-items: center; gap: 12px; }
.main span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.main strong { font: 550 13.5px var(--mono); }
.main small { display: block; font-size: 12px; margin-top: 3px; color: var(--soft); }
.help { color: var(--soft); font-size: 12px; padding: 12px 20px; display: flex; justify-content: space-between; gap: 6px; flex-wrap: wrap; border-top: 1px solid var(--line); }
</style>

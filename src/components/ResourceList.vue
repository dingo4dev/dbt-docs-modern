<script setup>
import { ref, computed, watch } from 'vue'
import { useWorkspace } from '../lib/workspace'
import { searchItems, kindName } from '../lib/project'
import Icon from './Icon.vue'

const props = defineProps({ items: Array, action: { type: String, default: 'docs' }, searchable: Boolean })
const emit = defineEmits(['select', 'navigate'])
const ws = useWorkspace()
const query = ref('')
const limit = ref(60)
const shown = computed(() => searchItems(props.items, query.value))
watch(query, () => limit.value = 60)
function select(r, primary) {
  if (primary && props.action === 'inspect') return emit('select', r)
  emit('navigate')
  if (primary === (props.action === 'docs')) ws.docs(r.id)
  else ws.center(r.id)
}
</script>

<template>
  <input v-if="searchable" v-model="query" type="search" :class="$style.search" aria-label="Filter resources" placeholder="Filter resources">
  <div v-if="shown.length">
    <div v-for="r in shown.slice(0, limit)" :key="r.id" :class="$style.row">
      <button :class="$style.resource" @click="select(r, true)">
        <Icon class="type-icon" :data-kind="r.kind" :name="r.kind" :size="17" />
        <span><strong>{{ r.title }}</strong><small>{{ kindName(r.kind) }}{{ r.mat ? ' · ' + r.mat : '' }}{{ r.hidden ? ' · Hidden' : '' }}</small></span>
      </button>
      <button v-if="action !== 'inspect'" class="btn icon" :aria-label="(action === 'docs' ? 'Show lineage for ' : 'Open docs for ') + r.title"
              :title="action === 'docs' ? 'Show lineage' : 'Open docs'" @click="select(r, false)">
        <Icon :name="action === 'docs' ? 'lineage' : 'document'" />
      </button>
    </div>
    <button v-if="limit < shown.length" class="btn outline" @click="limit += 60">Show more ({{ shown.length - limit }})</button>
  </div>
  <p v-else class="muted" :class="$style.empty">{{ query ? 'No matching resources' : 'No resources' }}</p>
</template>

<style module>
.row { display: flex; align-items: center; gap: 10px; border-bottom: 1px solid var(--line); padding-right: 6px; }
.row:hover { background: var(--canvas); }
.resource { display: flex; gap: 10px; align-items: center; padding: 9px 6px; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.resource strong { font: 550 .9rem/1.4 var(--mono); }
.resource small { display: block; color: var(--soft); font-size: 12px; margin-top: 2px; }
.empty { margin: 12px 0; font-size: .9rem; }
.search { width: 100%; margin-bottom: 10px; }
</style>

<script setup>
import { computed } from 'vue'
import Icon from '../components/Icon.vue'
import { kindName, isTest } from '../lib/project'
import { useWorkspace } from '../lib/workspace'

const props = defineProps({ item: Object, preview: Object, pinned: Boolean, inferredCount: Number })
defineEmits(['connections', 'members', 'list', 'focus', 'trace', 'clear'])
const ws = useWorkspace()
const summary = computed(() => {
  const r = props.item
  if (!r) return ''
  if (r.members) return r.members.length + (r.members.length === 1 ? ' resource' : ' resources') + ' in this layer'
  return r.description || r.info.find(([key]) => key === 'Label')?.[1] || r.relation || r.path || r.id
})
</script>

<template>
  <footer :class="$style.inspector">
    <template v-if="preview">
      <section :class="[$style.name, $style.column]" :aria-live="pinned ? 'polite' : 'off'">
        <small>{{ pinned ? 'Pinned' : 'Preview' }} · {{ preview.edges.length ? preview.edges.length +
          (preview.edges.length === 1 ? ' link' : ' links') : 'No matching column found' }}
          <template v-if="inferredCount"> · {{ inferredCount }} inferred</template>
        </small>
        <strong class="ellipsis" :title="preview.trace.title + '.' + preview.trace.name">{{ preview.trace.title }}.{{ preview.trace.name }}</strong>
      </section>
      <p v-if="!pinned" :class="$style.description">Select the column to pin its lineage.</p>
      <nav v-else :class="$style.buttons">
        <button class="btn outline" aria-label="Clear pin" @click="$emit('clear')"><Icon name="close" />Clear</button>
        <button class="btn primary" @click="$emit('trace')">Full trace <Icon name="arrow" /></button>
      </nav>
    </template>
    <template v-else-if="item">
      <div :class="$style.name" aria-live="polite">
        <span>Selected {{ kindName(item.kind).toLowerCase() }}{{ item.mat ? ' · ' + item.mat : '' }}</span>
        <strong class="ellipsis" :title="item.title">{{ item.title }}</strong>
      </div>
      <div :class="$style.description" :title="summary">{{ summary }}</div>
      <div :class="$style.buttons">
        <button v-if="item.members" class="btn primary" @click="$emit('members')">
          Explore layer <Icon name="arrow" />
        </button>
        <template v-else>
          <button v-if="item.tracing" class="btn" :class="$style.connections" @click="$emit('list')">
            <Icon name="list" /> View list
          </button>
          <button v-else-if="!isTest(item)" class="btn" :class="$style.connections" @click="$emit('connections')">
            <Icon name="lineage" /> Connections
          </button>
          <button v-if="item.tracing || item.id !== ws.focus || ws.scope !== 'direct'" class="btn outline"
                  @click="$emit('focus', item.id)"><Icon name="focus" />Focus here</button>
          <button class="btn primary" @click="ws.docs(item.id)">Open docs <Icon name="arrow" /></button>
        </template>
      </div>
    </template>
    <template v-else>
      <span class="muted">Select a resource to inspect it.</span>
      <button class="btn outline" @click="$emit('list')">View list</button>
    </template>
  </footer>
</template>

<style module>
.inspector {
  display: flex; align-items: center; padding: 13px clamp(14px,2.2vw,40px);
  gap: clamp(18px, 3vw, 54px); min-height: 78px; border-top: 1px solid var(--line); font-size: .9rem;
}
.name { display: grid; gap: 3px; min-width: 0; max-width: 32%; }
.name.column { max-width: 65%; }
.column small { color: var(--accent); font-weight: 550; }
.name span { font-size: 12px; color: var(--soft); }
.name strong { font: 600 14px/1.4 var(--mono); }
.description { color: var(--soft); font-size: 13px; line-height: 1.55; flex: 1; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.buttons { margin-left: auto; display: flex; align-items: center; gap: 8px; }
@media (max-width:940px) { .description { display: none; } .name { max-width: 46%; } }
@media (max-width:705px) {
  .inspector { gap: 8px; padding: 9px 12px; flex-wrap: wrap; }
  .name { max-width: 100%; }
  .buttons { gap: 6px; }
  .buttons button { padding-inline: 9px; font-size: 12px; }
}
@media(max-width:540px) {
  .name.column { max-width: 100%; }
  .name { width: 100%; display: flex; align-items: baseline; gap: 10px; }
  .name span { white-space: nowrap; font-size: 11px; }
  .buttons { width: 100%; }
  .buttons .connections { padding-inline: 1px; margin-right: auto; }
  .buttons button { gap: 4px; padding-inline: 7px; }
  .buttons button:last-child { margin-left: auto; }
}
@media(max-width:390px) { .buttons button svg { display: none; } }
</style>

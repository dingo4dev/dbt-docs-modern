<script setup>
import { ref, watch } from 'vue'
import Icon from './components/Icon.vue'
import Catalog from './catalog/Catalog.vue'
import Resource from './catalog/Resource.vue'
import Lineage from './graph/Lineage.vue'
import Search from './components/Search.vue'
import { provideWorkspace } from './lib/workspace'

const props = defineProps({ project: Object, reset: Boolean })
defineEmits(['manage'])
const ws = provideWorkspace(props.project, props.reset)
const seenCatalog = ref(false)
const seenGraph = ref(false)
watch(() => ws.page, name => {
  if (name === 'catalog') seenCatalog.value = true
  if (name === 'lineage') seenGraph.value = true
}, { immediate: true })
</script>

<template>
  <div :class="$style.shell">
    <header v-if="!ws.expanded" :class="$style.bar">
      <div :class="$style.brand"><Icon name="logo" :size="27" /><span>Material Docs</span></div>
      <span :class="$style.divider" aria-hidden="true">/</span>
      <button class="btn" :class="$style.project" aria-label="Project files" title="Project files" @click="$emit('manage')">
        <span class="ellipsis">{{ project.data.project }}</span><Icon name="down" :size="13" />
      </button>
      <nav :class="$style.nav" aria-label="Workspace">
        <button :aria-current="ws.page !== 'lineage' ? 'page' : null" @click="ws.catalog()"><Icon name="catalog"/>Catalog</button>
        <button :aria-current="ws.page === 'lineage' ? 'page' : null" :disabled="!project.focus" @click="ws.lineage()">
          <Icon name="lineage"/>Lineage
        </button>
      </nav>
      <div :class="$style.actions">
        <button class="btn" :class="$style.search" aria-label="Find a resource" title="Find a resource (Ctrl+K)"
                @click="ws.dialog = 'search'">
          <Icon name="search" :size="17" /><span>Find a resource</span><kbd>Ctrl K</kbd>
        </button>
        <button class="btn icon" :aria-label="ws.dark ? 'Use light mode' : 'Use dark mode'"
                :title="ws.dark ? 'Use light mode' : 'Use dark mode'" @click="ws.theme()">
          <Icon :name="ws.dark ? 'sun' : 'moon'" :size="18" />
        </button>
      </div>
    </header>
    <main :class="$style.body">
      <Lineage v-if="seenGraph" :class="ws.page !== 'lineage' && $style.hidden" :inert="ws.page !== 'lineage'" />
      <Catalog v-if="seenCatalog" :class="ws.page !== 'catalog' && $style.hidden" :inert="ws.page !== 'catalog'" />
      <Resource v-if="ws.page === 'docs'" :key="ws.detail" />
    </main>
    <Search v-if="ws.dialog === 'search' || ws.dialog === 'focus'" :focus-mode="ws.dialog === 'focus'" @close="ws.dialog = ''" />
  </div>
</template>

<style module>
.shell { height: 100vh; height: 100dvh; display: flex; flex-direction: column; overflow: hidden; }
.body { position: relative; flex: 1; min-height: 0; isolation: isolate; }
.body > * { position: absolute; inset: 0; }
.hidden { visibility: hidden !important; pointer-events: none; z-index: -1; }
.bar { display: flex; align-items: center; gap: var(--size-2); height: 59px; flex: none; border-bottom: 1px solid var(--line); padding: 0 clamp(14px,2.2vw,40px); }
.brand { display: inline-flex; align-items: center; gap: 9px; font-size: 17px; letter-spacing: -.05em; font-weight: 690; white-space: nowrap; }
.brand img { display: block; }
.divider { font-size: 20px; color: var(--edge); padding-inline: 6px 1px; }
.bar .project { min-width: 0; max-width: 23vw; font: 13px var(--mono); padding: 0 7px; }
.nav { height: 100%; display: flex; gap: 22px; margin-left: clamp(10px,3vw,48px); }
.nav button { display: flex; align-items: center; gap: 7px; color: var(--soft); font-size: .91rem; font-weight: 550; position: relative; }
.nav button:hover { color: var(--ink); }
.nav button[aria-current] { color: var(--accent); }
.nav button[aria-current]::after { position: absolute; content: ''; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--amber); }
.actions { display: flex; margin-left: auto; align-items: center; gap: 9px; }
.actions .search { background: var(--canvas); color: var(--soft); border: 1px solid var(--line); font-weight: 430; padding: 0 8px 0 10px; }
.search kbd { background: var(--paper); font: 11px var(--sans); border: 1px solid var(--line); border-radius: 4px; padding: 1px 4px; margin-left: 32px; }
@media(max-width:880px) {
  .search span, .search kbd { display: none; }
  .actions .search { border: 0; padding: 0 9px; background: none; }
  .actions { gap: 0; }
  .nav { gap: 15px; margin-left: 14px; }
}
@media(max-width:690px) {
  .bar { height: 50px; gap: 7px; padding: 0 10px; }
  .brand span, .divider, .nav svg { display: none; }
  .brand img { width: 23px; height: 23px; }
  .bar .project { flex-shrink: 1; max-width: 28vw; font-size: .8rem; padding: 0 4px; gap: 3px; }
  .nav { margin-left: auto; gap: 13px; }
  .nav button { font-size: .86rem; }
  .actions .search { min-width: 35px; }
}
@media(pointer:coarse) {
  .actions .search { min-width: 44px; }
}
</style>

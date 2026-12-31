<script setup>
import { computed, inject, onBeforeUnmount, ref, watchEffect } from 'vue'
import { useWorkspace, scopes, layouts } from '../lib/workspace'
import { isTest, plural } from '../lib/project'
import Icon from '../components/Icon.vue'
import Popover from '../components/Popover.vue'

defineProps({ compact: Boolean })
defineEmits(['list'])
const ws = useWorkspace()
const scopeControl = inject('scopeControl')
const scopeHost = ref()
const fields = ref()
const showSelectors = ref(false)
watchEffect(() => {
  if (scopeHost.value && fields.value) scopeControl({
    host: scopeHost.value, value: ws.scope, options: ws.selection ? { ...scopes, custom: 'Custom' } : scopes,
    change: key => ws.lineage(ws.focus, key),
    fields: fields.value, select: ws.selection?.select || '', exclude: ws.selection?.exclude || '',
    apply: (select, exclude) => {
      const error = ws.applySelectors(select, exclude)
      if (!error) showSelectors.value = false
      return error
    },
  })
}, { flush: 'post' })
onBeforeUnmount(() => scopeControl(null))

const focus = computed(() => ws.project.byId.get(ws.focus))
const counts = new Map()
for (const item of ws.project.items) counts.set(item.kind, (counts.get(item.kind) || 0) + 1)
const kinds = ws.project.kinds.filter(kind => !isTest({ kind }))
const tests = ws.project.items.filter(isTest).length
const hidden = ws.project.items.filter(r => r.hidden).length
const active = computed(() => ws.filters.excluded.length + Number(ws.filters.tests) + Number(ws.filters.hidden))
function exclude(kind) {
  const list = ws.filters.excluded
  ws.filters.excluded = list.includes(kind) ? list.filter(k => k !== kind) : [...list, kind]
}
</script>

<template>
  <header :class="$style.toolbar">
    <section :class="$style.title">
      <h1>Lineage</h1><small aria-hidden="true">/</small>
      <button :class="$style.pick" title="Focus on a resource" aria-label="Focus on a resource" @click="ws.dialog = 'focus'">
        <code class="ellipsis">{{ ws.selection ? 'Custom selection' : focus.title }}</code><Icon name="down" :size="14" />
      </button>
    </section>
    <section ref="scopeHost" :class="[$style.scopeHost, ws.selection && $style.custom]"></section>
    <nav :class="$style.tools" aria-label="Graph tools">
      <button class="btn" :class="[$style.toggle, ws.selection && $style.active]" aria-label="dbt selectors"
              :aria-expanded="showSelectors" aria-controls="selectors" @click="showSelectors = !showSelectors">
        <code>--select</code>
      </button>
      <Popover class="btn outline" label="Graph layout">
        <template #trigger>
          <Icon :name="ws.layout" /><span>{{ compact ? 'Compact' : layouts[ws.layout] }}</span><Icon name="down" :size="12" />
        </template>
        <template #default="{ close }">
          <div class="kicker" :class="$style.section">Layout</div>
          <button v-for="(name, key) in layouts" :key="key" class="menu-item" :aria-pressed="ws.layout === key"
                  @click="ws.lineage(ws.focus, ws.scope, key); close()">
            <Icon :name="key" />{{ compact && key === 'horizontal' ? 'Compact' : name }}
            <Icon v-if="ws.layout === key" name="check" />
          </button>
        </template>
      </Popover>
      <Popover class="btn" :class="[active && $style.active, $style.filters]" label="Graph filters" title="Graph filters">
        <template #trigger><Icon name="filter" :size="17" /><span>Filters</span><b v-if="active">{{ active }}</b></template>
        <div class="kicker" :class="$style.section">Resource types</div>
        <label v-for="kind in kinds" :key="kind" class="checkrow">
          <input type="checkbox" :checked="!ws.filters.excluded.includes(kind)" @change="exclude(kind)">
          {{ plural(kind) }} <small>{{ counts.get(kind) }}</small>
        </label>
        <div v-if="tests || hidden" class="separator"></div>
        <label v-if="tests" class="checkrow"><input v-model="ws.filters.tests" type="checkbox">Show tests<small>{{ tests }}</small></label>
        <label v-if="hidden" class="checkrow"><input v-model="ws.filters.hidden" type="checkbox">Show hidden<small>{{ hidden }}</small></label>
        <div class="separator"></div>
        <button class="menu-item" @click="ws.clearFilters()"><Icon name="reset" />Reset filters</button>
      </Popover>
      <button class="btn icon" aria-label="View resource list" title="View resource list" @click="$emit('list')">
        <Icon name="list" :size="18" />
      </button>
    </nav>
  </header>
  <section id="selectors" :class="[$style.selectors, showSelectors && $style.open]">
    <section ref="fields" :class="$style.fields"></section>
    <Popover class="btn icon" label="Selector examples" :width="370">
      <template #trigger>?</template>
      <section :class="$style.examples">
        <h3>dbt selectors</h3>
        <p><code>+fct_orders</code> includes all inputs.</p>
        <p><code>1+stg_orders+2</code> follows one step up and two down.</p>
        <p><code>@stg_orders</code> includes consumers and their inputs.</p>
        <p><code>stg_* tag:hourly</code> matches either group.</p>
        <p><code>path:models/staging,tag:hourly</code> matches both.</p>
        <p>Also try <code>source:payments</code> or <code>package:{{ ws.project.data.project }}</code>.</p>
        <p>Leave select empty to start with all resources. Visibility filters still apply.</p>
      </section>
    </Popover>
  </section>
  <p v-if="ws.selectorError" role="alert">{{ ws.selectorError }}</p>
</template>

<style module>
.toolbar {
  display: flex; align-items: center; gap: var(--size-4); padding: 13px clamp(14px,2.2vw,40px);
  border-bottom: 1px solid var(--line); flex: none;
}
.title { display: flex; gap: 12px; align-items: center; flex: 1; min-width: 0; }
.title h1 { font-size: 19px; }
.title > small { color: var(--edge); font-size: 1.3rem; }
.pick { display: flex; gap: 8px; align-items: center; font: 550 14px var(--mono); min-width: 0; min-height: 35px; }
.pick:hover, .pick svg { color: var(--soft); }
.scopeHost { flex: 0 0 19rem; min-width: 0; }
.scopeHost.custom { flex-basis: 24rem; }
.tools .toggle { display: none; }
.selectors {
  display: flex; gap: var(--size-1); align-items: flex-start; background: var(--paper);
  border-bottom: thin solid var(--line); padding: var(--size-2) clamp(1rem, 2.2vw, 2.65rem);
}
.fields { flex: 1; min-width: 0; max-width: 65rem; }
.examples { display: grid; gap: var(--size-2); padding: var(--size-2); overflow-wrap: anywhere; }
.examples code { color: var(--accent); }
.tools { display: flex; align-items: center; gap: 4px; }
.section { padding: 8px 9px; }
.tools .active { color: var(--accent); background: var(--tint); }
.tools .active b { font: 600 12px var(--mono); }
@media (max-width: 960px) {
  .filters span { display: none; }
  .toolbar { gap: 13px; }
}
@media (max-width: 805px) {
  .selectors:not(.open) { display: none; }
  .tools .toggle { display: inline-flex; }
  .selectors { padding-inline: var(--size-2); }
  .toolbar { display: grid; grid-template-columns: minmax(0,1fr) auto; row-gap: 7px; padding-block: 8px; }
  .scopeHost { grid-column: 1 / -1; grid-row: 2; }
  .title { gap: 8px; }
  .pick { font-size: 13px; }
  .tools { gap: 1px; }
}
@media (max-width: 610px) {
  .toolbar { padding-inline: 10px; gap: 6px; }
  .title h1, .title > small { display: none; }
  .tools > button { padding-inline: 7px; font-size: 12px; gap: 5px; }
  .tools .filters { min-width: 35px; }
}
@media (max-width: 490px) {
  .tools > button:nth-child(2) span { display: none; }
}
@media (pointer:coarse) {
  .pick, .tools > button { min-height: 44px; min-width: 44px; }
}
</style>

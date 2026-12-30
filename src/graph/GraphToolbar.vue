<script setup>
import { computed } from 'vue'
import { useWorkspace, scopes, layouts } from '../lib/workspace'
import { isTest, plural } from '../lib/project'
import Icon from '../components/Icon.vue'
import Popover from '../components/Popover.vue'

defineProps({ compact: Boolean })
defineEmits(['list'])
const ws = useWorkspace()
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
  <div :class="$style.toolbar">
    <div :class="$style.title">
      <h1>Lineage</h1><span aria-hidden="true">/</span>
      <button :class="$style.pick" title="Focus on a resource" aria-label="Focus on a resource" @click="ws.dialog = 'focus'">
        <span class="ellipsis">{{ focus.title }}</span><Icon name="down" :size="14" />
      </button>
    </div>
    <div :class="$style.scopes" role="group" aria-label="Lineage scope">
      <button v-for="(name, key) in scopes" :key="key" :aria-pressed="ws.scope === key"
              @click="ws.lineage(ws.focus, key)">{{ name }}</button>
    </div>
    <div :class="$style.tools">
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
    </div>
  </div>
</template>

<style module>
.toolbar {
  display: flex; align-items: center; gap: var(--size-4); padding: 13px clamp(14px,2.2vw,40px);
  border-bottom: 1px solid var(--line); flex: none;
}
.title { display: flex; gap: 12px; align-items: center; flex: 1; min-width: 0; }
.title h1 { font-size: 19px; }
.title > span { color: var(--edge); font-size: 20px; }
.pick { display: flex; gap: 8px; align-items: center; font: 550 14px var(--mono); min-width: 0; min-height: 35px; }
.pick:hover, .pick svg { color: var(--soft); }
.scopes { display: flex; align-items: center; gap: 3px; padding: 3px; border-radius: 7px; background: var(--subtle); }
.scopes button { padding: 0 14px; line-height: 1.2; height: 29px; text-align: center; font-size: 13px; font-weight: 520; color: var(--soft); border-radius: 5px; white-space: nowrap; }
.scopes button:hover { color: var(--ink); }
.scopes button[aria-pressed="true"] { background: var(--paper); color: var(--ink); box-shadow: var(--small-shadow); }
.tools { display: flex; align-items: center; gap: 4px; }
.section { padding: 8px 9px; }
.tools .active { color: var(--accent); background: var(--tint); }
.tools .active b { font: 600 12px var(--mono); }
@media (max-width: 960px) {
  .filters span { display: none; }
  .scopes button { padding-inline: 10px; }
  .toolbar { gap: 13px; }
}
@media (max-width: 805px) {
  .toolbar { display: grid; grid-template-columns: minmax(0,1fr) auto; row-gap: 7px; padding-block: 8px; }
  .scopes { grid-column: 1 / -1; grid-row: 2; }
  .scopes button { flex: 1; }
  .title { gap: 8px; }
  .pick { font-size: 13px; }
  .tools { gap: 1px; }
}
@media (max-width: 610px) {
  .toolbar { padding-inline: 10px; gap: 6px; }
  .title h1, .title > span { display: none; }
  .tools > button { padding-inline: 7px; font-size: 12px; gap: 5px; }
  .tools .filters { min-width: 35px; }
}
@media (max-width: 490px) {
  .tools > button:first-child span { display: none; }
}
@media (pointer:coarse) {
  .pick, .scopes button, .tools > button { min-height: 44px; min-width: 44px; }
}
</style>

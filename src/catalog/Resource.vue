<script setup>
import { computed } from 'vue'
import { useWorkspace, tabs } from '../lib/workspace'
import { isTest, kindName } from '../lib/project'
import ResourceList from '../components/ResourceList.vue'
import Icon from '../components/Icon.vue'
import Code from './Code.vue'
import Description from './Description.vue'

defineEmits(['browse'])
const ws = useWorkspace()
const item = computed(() => ws.project.byId.get(ws.detail))
const backLabel = computed(() => 'Back to ' + (ws.docsFrom || 'Catalog'))
const path = computed(() => (item.value.path || item.value.id).split('/'))
const groups = computed(() => [
  ['Upstream', item.value.up],
  ['Downstream', item.value.down.filter(r => !isTest(r))],
])
const counts = computed(() => ({
  columns: item.value.columns.length, tests: item.value.tests.length,
  dependencies: groups.value.reduce((n, [, list]) => n + list.length, 0),
}))
const available = computed(() => tabs.filter(key => {
  if (key === 'columns') return item.value.columns.length || ['model','source','snapshot','seed'].includes(item.value.kind)
  if (key === 'code') return item.value.code || item.value.compiled
  if (key === 'tests') return !isTest(item.value) &&
    (item.value.tests.length || ['model','source','snapshot','seed'].includes(item.value.kind))
  return true
}))
const active = computed(() => available.value.includes(ws.tab) ? ws.tab : available.value[0])
const metadata = computed(() => {
  const r = item.value
  return [
    ['Unique ID', r.id], ['Package', r.package], ['Path', r.path], ['Relation', r.relation],
    ['Alias', r.alias], ['Database', r.database], ['Schema', r.schema], ['Source', r.source],
    ['Version', r.version], ['Materialization', r.mat], ['Type', r.variant],
    ['Test name', r.testName], ['Column', r.column], ['Tags', r.tags.join(', ')], ...r.info,
  ].filter(([, value]) => value)
})
const star = computed(() => ws.stars.includes(item.value.id))
</script>

<template>
  <article :class="$style.page" :aria-label="'Documentation for ' + item.title">
    <section :class="$style.content">
      <header :class="$style.trail">
        <button class="btn icon" :class="$style.tree" aria-label="Browse project tree" aria-controls="project-tree"
                @click="$emit('browse')"><Icon name="panel" :size="19" /></button>
        <button class="btn icon outline" :aria-label="backLabel" :title="backLabel" @click="ws.back()">
          <Icon name="back" :size="19" />
        </button>
        <nav :class="$style.crumbs" aria-label="Breadcrumb">
          <button @click="ws.catalog()">Catalog</button>
          <span v-for="(part, i) of path" :key="i"><Icon name="right" :size="12" />{{ part }}</span>
        </nav>
      </header>
      <div :class="$style.heading">
        <h1>{{ item.title }}</h1>
        <button class="btn icon star" :aria-label="'Favorite ' + item.title" :aria-pressed="star" @click="ws.favorite(item.id)">
          <Icon name="star" :filled="star" :size="19" />
        </button>
        <button class="btn primary" @click="ws.center(item.id)"><Icon name="lineage" />Show lineage</button>
      </div>
      <div :class="$style.subtitle">
        <span><Icon class="type-icon" :data-kind="item.kind" :name="item.kind" />{{ kindName(item.kind) }}</span>
        <span v-if="item.mat">{{ item.mat }}</span>
        <code v-if="item.relation">{{ item.relation }}</code>
        <span v-for="tag in item.tags" :key="tag">#{{ tag }}</span>
        <span v-if="item.hidden">Hidden in project</span>
      </div>
      <Description v-if="item.description" :text="item.description" :class="$style.intro" />
      <nav :class="$style.tabs" aria-label="Documentation sections">
        <button v-for="key in available" :key="key" :aria-current="active === key ? 'page' : null"
                @click="ws.docs(item.id, key)">
          {{ kindName(key) }}<span v-if="counts[key] != null">{{ counts[key] }}</span>
        </button>
      </nav>
      <section v-if="active === 'columns'" aria-label="Columns">
        <table v-if="item.columns.length" :class="$style.cols">
          <thead><tr><th>Column name</th><th>Type</th><th>Description</th></tr></thead>
          <tbody>
            <tr v-for="(col, index) in item.columns" :key="index">
              <td><code>{{ col.name }}</code>
                <small v-if="col.constraints?.length">{{ col.constraints.join(' · ') }}</small></td>
              <td><code>{{ col.type || '—' }}</code></td>
              <td><Description v-if="col.description" :text="col.description" /><span v-else>—</span></td>
            </tr>
          </tbody>
        </table>
        <p v-else class="muted">No columns documented for this resource.</p>
      </section>
      <Code v-else-if="active === 'code'" :item="item" />
      <section v-else-if="active === 'tests'" aria-label="Test definitions">
        <p v-if="!item.tests.length" class="muted">No tests defined for this resource.</p>
        <template v-else>
          <p :class="$style.note">Test definitions from the manifest. Run results are unavailable.</p>
          <button v-for="test in item.tests" :key="test.id" :class="$style.test" @click="ws.docs(test.id, 'code')">
            <Icon name="test" /><strong>{{ test.testName || kindName(test.kind) }}</strong>
            <code>{{ test.column || 'Model' }}</code><span>{{ test.name }}</span><Icon name="right" :size="14" />
          </button>
        </template>
      </section>
      <section v-else-if="active === 'dependencies'" aria-label="Dependencies">
        <div :class="$style.deps">
          <section v-for="[name, list] in groups" :key="name">
            <h2>{{ name }} · {{ list.length }}</h2>
            <ResourceList :items="list" :searchable="list.length > 12" />
          </section>
        </div>
        <p v-if="item.missing.length" :class="$style.note">Unresolved dependencies · {{ item.missing.join(', ') }}</p>
      </section>
      <dl v-else :class="$style.details">
        <div v-for="[label, value] in metadata" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
      </dl>
    </section>
  </article>
</template>

<style module>
.page { flex: 1; min-width: 0; background: var(--paper); overflow: auto; overflow-wrap: anywhere; }
.trail .tree { display: none; }
@media (max-width: 56.5625em) { .trail .tree { display: inline-flex; } }
.content { max-width: 1180px; margin: 0 auto; padding: clamp(18px,3.2vw,48px) clamp(15px,4.5vw,68px) 60px; }
.trail { display: flex; align-items: center; gap: 12px; }
.crumbs, .subtitle { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: .85rem; color: var(--soft); }
.crumbs button { color: var(--accent); font-weight: 540; }
.crumbs span { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.heading { display: flex; gap: 12px; align-items: center; margin: 20px 0 10px; }
.heading h1 { font: 600 clamp(22px,3vw,32px)/1.3 var(--mono); letter-spacing: -.04em; }
.heading button:last-child { margin-left: auto; }
.subtitle { gap: 10px 16px; }
.subtitle span { display: inline-flex; gap: 5px; align-items: center; }
.intro { margin-top: 18px; max-width: 84ch; color: var(--soft); line-height: 1.65; }
.tabs { margin: 25px 0 19px; border-bottom: 1px solid var(--line); display: flex; gap: clamp(14px,3vw,36px); flex-wrap: wrap; }
.tabs button { display: flex; align-items: center; gap: 6px; min-height: 43px; font-size: .93rem; font-weight: 560; position: relative; color: var(--soft); }
.tabs span { color: var(--quiet); font: 12px var(--mono); }
.tabs [aria-current], .tabs button:hover { color: var(--accent); }
.tabs [aria-current]::after { position: absolute; content: ''; inset: auto 0 -1px; height: 2px; background: var(--amber); }
.cols { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: .91rem; text-align: left; color: var(--soft); }
.cols > thead th { font-size: .81rem; font-weight: 550; background: var(--canvas); }
.cols > thead th:first-child { width: 27%; }
.cols > thead th:nth-child(2) { width: 17%; }
.cols > tbody > tr > td, .cols > thead th { padding: 12px; border-bottom: 1px solid var(--line); vertical-align: top; }
.cols code { font-size: .87rem; }
.cols td:first-child code { color: var(--ink); font-weight: 560; }
.cols td:nth-child(2) code { color: var(--sage); }
.cols small { display: block; color: var(--soft); }
.note { font-size: .9rem; color: var(--soft); margin: 12px 0; }
.test { border-bottom: 1px solid var(--line); display: grid; grid-template-columns: 20px minmax(0,1fr) minmax(0,1fr) minmax(0,2fr) 16px; gap: 12px; width: 100%; align-items: center; min-height: 48px; padding: 10px 4px; font-size: .9rem; }
.test:hover { background-color: var(--canvas); }
.test span { color: var(--soft); font-size: 12px; }
.deps { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
.deps h2 { font-size: 1rem; margin-bottom: 12px; }
.details > div { display: grid; grid-template-columns: minmax(105px,23%) 1fr; align-items: baseline; padding: 11px; border-bottom: 1px solid var(--line); gap: 14px; }
.details dt { color: var(--soft); font-size: .9rem; }
.details dd { font: 13.5px/1.45 var(--mono); }
@media(max-width:680px) {
  .tabs { gap: 0 17px; }
  .tabs button { font-size: 13px; min-height: 44px; }
  .heading { flex-wrap: wrap; gap: 7px; }
  .heading h1 { max-width: calc(100% - 52px); }
  .heading button:last-child { margin-left: 0; }
  .cols, .cols > tbody { display: block; }
  .cols > thead { display: none; }
  .cols > tbody > tr { display: grid; grid-template-columns: 1fr auto; gap: 6px; padding: 10px 0; border-bottom: 1px solid var(--line); }
  .cols > tbody > tr > td { padding: 0; border: 0; }
  .cols > tbody > tr > td:last-child { grid-column: 1 / -1; }
  .cols > tbody > tr > td:nth-child(2) { max-width: 35vw; }
  .deps { grid-template-columns: 1fr; }
  .test { grid-template-columns: 20px 1fr 1fr 15px; }
  .test span { grid-row: 2; grid-column: 2 / span 2; }
}
</style>

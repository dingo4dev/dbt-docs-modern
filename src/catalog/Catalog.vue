<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from '../components/Icon.vue'
import Popover from '../components/Popover.vue'
import TreeBranch from './TreeBranch.vue'
import Resource from './Resource.vue'
import { useWorkspace } from '../lib/workspace'
import { dateLabel, isTest, kindName, kindSort, plural, resourceTree, searchItems } from '../lib/project'

const ws = useWorkspace()
const project = ws.project
const sections = [['all', 'catalog', 'All resources'], ['stars', 'star', 'Favorites'], ['recent', 'clock', 'Recently viewed']]
const section = ref('all')
const drawer = ref(false)
const divider = ref()
const treeHandle = inject('treeHandle')
onMounted(() => treeHandle(divider.value))
onBeforeUnmount(() => treeHandle(null))
const query = ref('')
const type = ref('')
const hidden = ref(false)
const tests = ref(false)
const tags = ref([])
const mats = ref([])
const group = ref('')
const sort = ref('name')
const limit = ref(80)
const scroll = ref()
const options = key => [...new Set(project.items.flatMap(n => n[key] || []))].sort()
const allTags = options('tags')
const materials = options('mat')
const hasHidden = project.items.some(n => n.hidden)
const hasTests = project.items.some(isTest)
const filterCount = computed(() => tags.value.length + mats.value.length + Number(hidden.value) + Number(tests.value))
const treeItems = computed(() => project.items.filter(n => (hidden.value || !n.hidden) && (tests.value || !isTest(n))))
const tree = computed(() => [...resourceTree(treeItems.value).children.values()].sort((a, b) =>
  kindSortByLabel(a.name, b.name)))
const kindSortByLabel = (a, b) => kindSort(project.kinds.find(k => plural(k) === a), project.kinds.find(k => plural(k) === b))
const all = computed(() => section.value === 'all' ? treeItems.value :
  ws[section.value].map(id => project.byId.get(id)).filter(Boolean))
const available = computed(() => project.kinds.filter(k => all.value.some(r => r.kind === k)))
const updated = row => {
  if (!row.updated) return 0
  return Number(row.updated) * 1000 || Date.parse(row.updated.replace('UTC', ' UTC')) || 0
}
const matching = computed(() => {
  const items = searchItems(all.value, query.value).filter(r =>
    (!type.value || r.kind === type.value) &&
    (!tags.value.length || r.tags.some(tag => tags.value.includes(tag))) &&
    (!mats.value.length || mats.value.includes(r.mat))
  )
  if (sort.value === 'updated') items.sort((a,b) => updated(b) - updated(a))
  else if (sort.value === 'links') items.sort((a,b) => b.up.length - a.up.length)
  else if (sort.value === 'name' && !query.value && section.value !== 'all') items.sort((a,b) => a.name.localeCompare(b.name))
  return items
})
const blocks = computed(() => {
  const groups = new Map()
  for (const r of matching.value.slice(0, limit.value)) {
    const key = group.value ? (r[group.value] || 'Unspecified') : ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r)
  }
  return [...groups].sort(([a],[b]) => a.localeCompare(b))
})
function clear() {
  type.value = ''
  query.value = ''
  hidden.value = false
  tests.value = false
  tags.value = []
  mats.value = []
}
function change(key) {
  clear()
  section.value = key
  sort.value = key === 'recent' ? 'recent' : 'name'
  drawer.value = false
  if (ws.page === 'docs') ws.catalog()
}
function count(key) {
  return key === 'all' ? treeItems.value.length : ws[key].filter(id => project.byId.has(id)).length
}
watch([query, type, section, filterCount, group, sort], () => {
  limit.value = 80
  if (scroll.value) scroll.value.scrollTop = 0
})
watch(available, kinds => { if (!kinds.includes(type.value)) type.value = '' })
watch([() => ws.page, () => ws.detail], () => drawer.value = false)
</script>

<template>
  <section :class="[$style.catalog, ws.treeCollapsed && $style.collapsed]" aria-label="Catalog" @keydown.esc="drawer = false">
    <button v-if="drawer" :class="$style.shade" aria-label="Close navigation" @click="drawer = false"></button>
    <aside id="project-tree" :class="[$style.sidebar, drawer && $style.open]" aria-label="Project tree">
      <header :class="$style.asideHead">
        <strong class="kicker">Browse</strong>
        <button class="btn icon" :class="$style.desktop" aria-label="Collapse project tree" title="Collapse project tree"
                aria-controls="project-tree" aria-expanded="true" @click="ws.treeCollapsed = true"><Icon name="panel" :size="18" /></button>
        <button class="btn icon" :class="$style.mobile" aria-label="Close tree" @click="drawer = false"><Icon name="close" /></button>
      </header>
      <button v-for="[id, icon, name] in sections" :key="id" class="menu-item" :aria-pressed="ws.page === 'catalog' && section === id" @click="change(id)">
        <Icon :name="icon"/>{{ name }}<small>{{ count(id) }}</small>
      </button>
      <hr class="separator">
      <header class="kicker" :class="$style.asideHead">Project files</header>
      <TreeBranch v-for="branch in tree" :key="branch.key" :branch="branch" :depth="0" @navigate="drawer = false" />
    </aside>
    <section ref="divider" :class="$style.divider"></section>
    <button v-if="ws.treeCollapsed" class="btn icon" :class="[$style.desktop, $style.reopen]" aria-label="Expand project tree"
            aria-controls="project-tree" aria-expanded="false" title="Expand project tree" @click="ws.treeCollapsed = false"><Icon name="panel" :size="18" /></button>
    <Resource v-if="ws.page === 'docs'" :key="ws.detail" @browse="drawer = true" />
    <section v-show="ws.page === 'catalog'" :class="$style.main">
      <header :class="$style.title">
        <button class="btn icon" :class="$style.mobile" aria-label="Browse project tree" @click="drawer = true"><Icon name="panel" :size="19" /></button>
        <h1>{{ section === 'all' ? 'Catalog' : sections.find(s => s[0] === section)[2] }}</h1>
        <small aria-live="polite">{{ matching.length }} {{ matching.length === 1 ? 'resource' : 'resources' }}</small>
        <small v-if="project.data.generated" :class="$style.generated">Generated {{ dateLabel(project.data.generated) }}</small>
      </header>
      <div :class="$style.toolbar">
        <div :class="$style.find">
          <Icon name="search"/>
          <input v-model="query" type="search" aria-label="Filter catalog" placeholder="Filter catalog">
        </div>
        <select v-model="type" aria-label="Resource type">
          <option value="">All types</option>
          <option v-for="k in available" :key="k" :value="k">{{ plural(k) }}</option>
        </select>
        <Popover label="Catalog filters" class="btn outline" :width="256">
          <template #trigger><Icon name="filter" />Filters <span v-if="filterCount">{{ filterCount }}</span></template>
          <template v-if="section === 'all'">
            <label v-if="hasTests" class="checkrow"><input v-model="tests" type="checkbox">Show tests</label>
            <label v-if="hasHidden" class="checkrow"><input v-model="hidden" type="checkbox">Show hidden</label>
          </template>
          <div v-if="materials.length" :class="$style.groupHead" class="kicker">Materialization</div>
          <label v-for="mat in materials" :key="mat" class="checkrow">
            <input v-model="mats" type="checkbox" :value="mat">{{ mat }}
          </label>
          <div v-if="allTags.length" :class="$style.groupHead" class="kicker">Tags</div>
          <label v-for="tag in allTags" :key="tag" class="checkrow">
            <input v-model="tags" type="checkbox" :value="tag">{{ tag }}
          </label>
          <div class="separator"></div>
          <button class="menu-item" @click="clear"><Icon name="reset"/>Clear filters</button>
        </Popover>
        <Popover class="btn outline" label="Sort and group">
          <template #trigger><Icon name="sort" /><span>Sort</span><Icon name="down" :size="12" /></template>
          <div :class="$style.groupHead" class="kicker">Sort by</div>
          <button v-for="[key, label] in [['name','Name'],['updated','Last updated'],['links','Upstream count'], ...(section === 'recent' ? [['recent','Last viewed']] : [])]"
                  :key="key" class="menu-item" :aria-pressed="sort === key" @click="sort = key">{{ label }}<Icon v-if="sort === key" name="check" /></button>
          <div class="separator"></div>
          <div :class="$style.groupHead" class="kicker">Group by</div>
          <button v-for="[key, label] in [['','None'],['schema','Schema'],['database','Database']]" :key="key"
                  class="menu-item" :aria-pressed="group === key" @click="group = key">{{ label }}<Icon v-if="group === key" name="check" /></button>
        </Popover>
      </div>
      <div v-if="filterCount" :class="$style.active">
        <span v-if="tests">Tests included</span><span v-if="hidden">Hidden included</span>
        <span v-for="m in mats" :key="m">{{ m }}</span><span v-for="t in tags" :key="t">#{{ t }}</span>
        <button @click="clear">Clear filters</button>
      </div>
      <div ref="scroll" :class="$style.scroll">
        <div v-if="!matching.length" :class="$style.empty">
          <h2>{{ section !== 'all' && !all.length ? section === 'stars' ? 'No favorites yet' : 'No recent resources' : 'No matching resources' }}</h2>
          <p v-if="section === 'stars' && !all.length">Use the star next to a resource to save it here.</p>
          <button v-if="section !== 'all' && !all.length" class="btn outline" @click="change('all')">Browse all resources</button>
          <button v-else-if="project.items.length" class="btn outline" @click="clear">Clear filters</button>
          <p v-else>This manifest contains no supported resources.</p>
        </div>
        <table v-else :class="$style.table" aria-label="Catalog resources">
          <thead><tr><th aria-label="Favorite"></th><th>Resource</th><th>Type</th><th>Schema</th>
            <th>{{ sort === 'updated' ? 'Last updated' : sort === 'links' ? 'Upstream' : 'Description' }}</th><th aria-label="Lineage"></th></tr></thead>
          <tbody v-for="[label, items] in blocks" :key="label">
            <tr v-if="label"><th :class="$style.group" colspan="6">{{ label }}</th></tr>
            <tr v-for="r in items" :key="r.id">
              <td><button class="btn icon star" :aria-label="'Favorite ' + r.title" :aria-pressed="ws.stars.includes(r.id)" @click="ws.favorite(r.id)">
                <Icon name="star" :filled="ws.stars.includes(r.id)" /></button></td>
              <td>
                <button :class="$style.name" @click="ws.docs(r.id)">
                  <Icon class="type-icon" :name="r.kind" :data-kind="r.kind" />
                  <span><template v-for="(part, i) in r.title.split(/(?<=[_.])/)" :key="i"><wbr v-if="i">{{ part }}</template></span>
                </button>
                <small :class="$style.kind">{{ kindName(r.kind) }}{{ r.mat ? ' · ' + r.mat : '' }}</small>
                <small v-if="r.hidden">Hidden</small>
              </td>
              <td>{{ kindName(r.kind) }}<small v-if="r.mat">{{ r.mat }}</small></td>
              <td>{{ r.schema || '—' }}</td>
              <td><div :class="$style.description" :title="r.description">{{ sort === 'updated' ? dateLabel(r.updated) || '—' :
                sort === 'links' ? r.up.length : r.description || '—' }}</div></td>
              <td><button class="btn icon" :aria-label="'Show lineage for ' + r.title" title="Show lineage" @click="ws.center(r.id)"><Icon name="lineage" :size="18" /></button></td>
            </tr>
          </tbody>
        </table>
        <button v-if="matching.length > limit" class="btn outline" :class="$style.more" @click="limit += 80">Show more · {{ matching.length - limit }} left</button>
      </div>
    </section>
  </section>
</template>

<style module>
.catalog { display: flex; min-height: 0; background: var(--paper); }
.sidebar { flex: 0 0 var(--tree-width, 19rem); min-width: 0; max-width: 40%; overflow: auto; background: var(--canvas); padding: var(--size-3) var(--size-2) var(--size-7); }
.sidebar hr { border: none; }
.divider { display: flex; flex: none; }
.catalog .reopen { align-self: flex-start; margin: var(--size-3) 0 0 var(--size-2); background: var(--canvas); }
@media (width > 56.5625em) {
  .collapsed :is(.sidebar,.divider) { display: none; }
}
.sidebar small { color: var(--soft); font-size: .8rem; }
.asideHead, .groupHead { display: flex; align-items: center; justify-content: space-between; min-height: 35px; padding: 0 10px; overflow-wrap: anywhere; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; padding-inline: clamp(13px, 2.6vw, 50px); }
.title { display: flex; align-items: baseline; gap: 12px; margin: 25px 0 18px; }
.title > small, .active { font-size: .85rem; color: var(--soft); }
.generated { margin-left: auto; }
.toolbar { display: flex; align-items: center; gap: 8px; padding-bottom: 16px; }
.toolbar select { border-color: var(--line); }
.find { flex: 1; position: relative; }
.find input { width: min(100%,450px); padding-left: 35px; }
.find svg { position: absolute; top: 50%; transform: translateY(-50%); left: 10px; color: var(--soft); }
.active { margin-bottom: 14px; display: flex; flex-wrap: wrap; gap: 10px; }
.active button { color: var(--accent); font-weight: 580; }
.scroll { min-height: 0; flex: 1; overflow: auto; padding-bottom: 24px; }
.table { border-collapse: separate; border-spacing: 0; width: 100%; text-align: left; table-layout: fixed; overflow-wrap: anywhere; }
.table td, .table th { border-bottom: 1px solid var(--line); padding: 7px; font-size: .87rem; color: var(--soft); }
.table thead th { font-weight: 550; font-size: .8rem; background: var(--canvas); position: sticky; top: 0; z-index: 1; height: 36px; }
.table :is(th,td):first-child, .table :is(th,td):last-child { width: 46px; padding: 4px; }
.table :is(th,td):nth-child(2) { width: 30%; }
.table :is(th,td):nth-child(3) { width: 14%; }
.table :is(th,td):nth-child(4) { width: 16%; }
.table tbody .group { background: var(--subtle); font-size: 12px; padding: 8px 10px; font-weight: 620; }
.table small { display: block; font-size: .78rem; color: var(--quiet); }
.table .kind { display: none; }
.table tbody tr:hover { background: var(--canvas); }
.description { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.name { color: var(--ink); font: 540 .91rem/1.4 var(--mono); display: flex; align-items: center; gap: 8px; min-height: 36px; width: 100%; }
.name:hover { color: var(--accent); }
.empty { margin: 10vh 0; display: grid; justify-items: center; text-align: center; gap: var(--size-3); }
.empty p { color: var(--soft); }
.more { margin-top: 16px; }
.catalog .mobile, .shade { display: none; }
@media(max-width:1024px) { .table :is(td,th):nth-child(4) { display: none; } }
@media(max-width:905px) {
  .catalog .mobile { display: inline-flex; }
  .shade { display: block; position: absolute; inset: 0; z-index: 12; background: #13141357; }
  .catalog .desktop, .divider, .sidebar { display: none; }
  .sidebar { max-width: none; }
  .open { display: block; position: absolute; inset: 0 auto 0 0; width: min(325px,90%); z-index: 13; box-shadow: var(--raised); }
  .title { align-items: center; margin: 13px 0; gap: 8px; }
}
@media(max-width:660px) {
  .title h1 { font-size: 18px; }
  .toolbar { flex-wrap: wrap; padding-bottom: 9px; }
  .find { flex: 0 0 100%; }
  .find input { width: 100%; }
  .toolbar select { flex: 1; }
  .toolbar > button { font-size: 12px; padding-inline: 8px; gap: 5px; }
  .generated, .table :is(th,td):nth-child(5) { display: none; }
  .table :is(th,td):nth-child(3) { width: 24%; }
  .table :is(th,td):nth-child(2) { width: auto; padding-left: 0; }
  .table td { font-size: 12px; }
  .name { font-size: 12.5px; gap: 5px; }
  .table :is(th,td):first-child, .table :is(th,td):last-child { padding-inline: 0; }
}
@media(pointer:coarse) { .name { min-height: 44px; } }
@media(max-width:480px) {
  .table :is(th,td):nth-child(3) { display: none; }
  .table .kind { display: block; margin: -3px 0 4px 21px; pointer-events: none; }
  .table .name { min-height: 36px; padding: 7px 0; }
  .table td:nth-child(2) { padding-block: 3px; }
}
</style>

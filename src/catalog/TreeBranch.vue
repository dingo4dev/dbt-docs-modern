<script setup>
import { computed, ref, watch } from 'vue'
import { useWorkspace } from '../lib/workspace'
import { foldersFor, plural } from '../lib/project'
import Icon from '../components/Icon.vue'

const props = defineProps({ branch: Object, depth: Number })
const emit = defineEmits(['navigate'])
const ws = useWorkspace()
const limit = ref(70)
const opened = ref(props.depth > 0 ? props.depth < 3 : props.branch.name === 'Models')
const folders = computed(() => [...props.branch.children.values()].sort((a,b) => a.name.localeCompare(b.name)))
const current = computed(() => ws.page === 'docs' && ws.project.byId.get(ws.detail))
watch(current, item => {
  if (!item) return
  const path = [plural(item.kind), ...foldersFor(item)]
  if ('/' + path.slice(0, props.depth + 1).join('/') !== props.branch.key) return
  opened.value = true
  if (path.length === props.depth + 1) {
    limit.value = Math.max(limit.value, props.branch.items.indexOf(item) + 1)
  }
}, { immediate: true })
</script>

<template>
  <section>
    <button :class="$style.folder" :aria-expanded="opened" @click="opened = !opened">
      <Icon :name="opened ? 'down' : 'right'" :size="13" />
      <Icon v-if="depth" name="folder" :size="15" />
      <strong class="ellipsis" :title="branch.name">{{ branch.name }}</strong>
      <small>{{ branch.count }}</small>
    </button>
    <section v-if="opened" :class="$style.children">
      <TreeBranch v-for="folder in folders" :key="folder.key" :depth="depth + 1" :branch="folder" @navigate="emit('navigate')" />
      <button v-for="r in branch.items.slice(0, limit)" :key="r.id" :class="$style.item" :title="r.title"
              :aria-current="current === r ? 'page' : null" @click="emit('navigate'); ws.docs(r.id)">
        <Icon class="type-icon" :data-kind="r.kind" :name="r.kind" :size="14" />
        <code class="ellipsis">{{ r.title }}</code>
      </button>
      <button v-if="branch.items.length > limit" class="btn" @click="limit += 70">Show more</button>
    </section>
  </section>
</template>

<style module>
.folder, .item { min-height: 32px; padding: 4px 7px; border-radius: 5px; display: flex; align-items: center; gap: 6px; width: 100%; font: 520 .89rem var(--sans); }
.item { font: 12.5px var(--mono); letter-spacing: -.02em; }
.folder:hover, .item:hover { background: var(--hover); }
.folder strong, .item code { font: inherit; }
.item[aria-current] { color: var(--accent); background: var(--tint); font-weight: 600; }
.folder svg, .folder small { color: var(--soft); }
.folder small { margin-left: auto; font-size: 12px; }
.children { border-left: 1px solid var(--line); margin-left: 13px; padding-left: 4px; }
@media(pointer:coarse) { .folder, .item { min-height: 44px; } }
</style>

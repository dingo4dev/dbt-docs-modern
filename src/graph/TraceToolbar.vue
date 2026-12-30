<script setup>
import Icon from '../components/Icon.vue'

defineProps({ column: Object, direct: Boolean })
defineEmits(['back', 'update:direct', 'evidence'])
</script>

<template>
  <nav :class="$style.bar" aria-label="Column lineage">
    <button class="btn outline" aria-label="Back to graph" title="Back to graph" @click="$emit('back')">
      <Icon name="back" /><span>Back to graph</span>
    </button>
    <h1>Column lineage</h1>
    <code class="ellipsis" :title="column.title + '.' + column.name">{{ column.title }}.{{ column.name }}</code>
    <label class="btn"><input type="checkbox" :checked="direct" @change="$emit('update:direct', $event.target.checked)">Direct only</label>
    <button class="btn outline" @click="$emit('evidence')">SQL evidence</button>
  </nav>
</template>

<style module>
.bar {
  display: flex; align-items: center; flex: none; gap: var(--size-3);
  padding: 13px clamp(14px,2.2vw,40px); border-bottom: 1px solid var(--line);
}
.bar h1 { font-size: 19px; white-space: nowrap; }
.bar code { font: 550 14px var(--mono); flex: 1; }
@media (max-width: 960px) {
  .bar { gap: var(--size-2); }
  .bar button span { display: none; }
}
@media (max-width: 805px) {
  .bar { display: grid; grid-template-columns: auto 1fr auto auto; padding: 8px 10px; gap: 7px; }
  .bar h1 { font-size: 1rem; }
  .bar code { grid-column: 1 / -1; grid-row: 2; line-height: 35px; }
  .bar label, .bar button { font-size: .83rem; padding-inline: var(--size-2); }
}
@media (max-width: 455px) {
  .bar h1 { position: absolute; clip-path: inset(50%); }
  .bar label { grid-column: 3; }
}
</style>

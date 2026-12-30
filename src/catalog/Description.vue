<script setup>
import { computed } from 'vue'

// Preserve documentation as text. Recognize simple dbt pipe tables without
// handing arbitrary HTML, scripts or URLs to a Markdown renderer.
const props = defineProps({ text: String })
function cells(line) {
  return line.trim().slice(1, -1).split('|').map(c => c.trim())
}
const blocks = computed(() => (props.text || '').split(/\r?\n\s*\r?\n/).map(paragraph => {
  const lines = paragraph.split(/\r?\n/)
  if (lines.length >= 3 && lines.every(line => /^\s*\|.*\|\s*$/.test(line)) &&
      cells(lines[1]).every(value => /^:?-{3,}:?$/.test(value))) {
    return { header: cells(lines[0]), rows: lines.slice(2).map(cells) }
  }
  return { text: paragraph }
}))
</script>

<template>
  <div :class="$style.doc">
    <template v-for="(block, i) in blocks" :key="i">
      <p v-if="!block.rows">{{ block.text }}</p>
      <details v-else>
        <summary>{{ block.header.join(' · ') }} ({{ block.rows.length }})</summary>
        <table>
          <thead><tr><th v-for="(h, j) in block.header" :key="j">{{ h }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, j) in block.rows" :key="j">
              <td v-for="(c, k) in row" :key="k">{{ c }}</td>
            </tr>
          </tbody>
        </table>
      </details>
    </template>
  </div>
</template>

<style module>
.doc { overflow-wrap: anywhere; display: grid; gap: 6px; }
.doc p { white-space: pre-line; }
.doc summary { color: var(--accent); }
.doc table { margin: 5px 0; font-size: 12.5px; border-collapse: collapse; text-align: left; }
.doc :is(th,td) { vertical-align: top; padding: 5px 10px 5px 0; border-bottom: 1px solid var(--line); }
</style>

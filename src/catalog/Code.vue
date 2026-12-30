<script setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import Icon from '../components/Icon.vue'

const props = defineProps({ item: Object })
const mode = ref(props.item.code ? 'source' : 'compiled')
const text = computed(() => mode.value === 'source' ? props.item.code : props.item.compiled)
const copied = ref('')
const block = ref()
let timer
async function copy() {
  clearTimeout(timer)
  const value = text.value
  try {
    await navigator.clipboard.writeText(value)
    copied.value = 'Copied'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(block.value)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    try {
      if (!document.execCommand('copy')) throw new Error()
      copied.value = 'Copied'
      selection.removeAllRanges()
    } catch { copied.value = 'Selected · press Ctrl+C' }
  }
  timer = setTimeout(() => copied.value = '', 2600)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div v-if="text" :class="$style.box">
    <div :class="$style.tools">
      <button v-if="item.code" class="btn" :aria-pressed="mode === 'source'" @click="mode = 'source'; copied = ''">Source</button>
      <button v-if="item.compiled" class="btn" :aria-pressed="mode === 'compiled'" @click="mode = 'compiled'; copied = ''">Compiled</button>
      <span class="kicker">{{ item.language || 'SQL' }}</span>
      <button class="btn" aria-label="Copy code" aria-live="polite" @click="copy">
        <Icon :name="copied === 'Copied' ? 'check' : 'copy'" />{{ copied || 'Copy' }}
      </button>
    </div>
    <pre><code ref="block">{{ text }}</code></pre>
  </div>
  <p v-else class="muted">No source or compiled code was included for this resource.</p>
</template>

<style module>
.box { background: var(--canvas); border: 1px solid var(--line); border-radius: 8px; }
.tools { display: flex; align-items: center; padding: 6px; border-bottom: 1px solid var(--line); gap: 5px; flex-wrap: wrap; }
.tools button[aria-pressed="true"] { background: var(--paper); color: var(--accent); box-shadow: var(--small-shadow); }
.tools span { margin-left: auto; }
.box pre { padding: 18px; color: var(--ink); white-space: pre; overflow: auto; tab-size: 2; font: 13px/1.75 var(--mono); }
@media(max-width:540px) {
  .tools span { display: none; }
  .tools button { padding-inline: 5px; font-size: .81rem; }
  .tools button:last-child { margin-left: auto; }
}
</style>

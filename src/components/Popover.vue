<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({ label: String, width: { type: Number, default: 236 }, alignLeft: Boolean })
defineOptions({ inheritAttrs: false })
const opened = ref(false)
const anchor = ref()
const panel = ref()
const pos = ref({})
const style = computed(() => ({ width: props.width + 'px', ...pos.value }))

function place() {
  const rect = anchor.value.getBoundingClientRect()
  const width = Math.min(props.width, innerWidth - 20)
  const x = props.alignLeft ? rect.left : rect.right - width
  pos.value = { left: Math.max(10, Math.min(innerWidth - width - 10, x)) + 'px',
    top: (rect.bottom + 6) + 'px', maxHeight: Math.max(innerHeight - rect.bottom - 16, 140) + 'px' }
}
function close() {
  opened.value = false
  anchor.value?.focus({ preventScroll: true })
}
function outside(e) {
  if (!panel.value?.contains(e.target) && !anchor.value?.contains(e.target)) opened.value = false
}
function keyboard(e) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    close()
  }
}
function listen(start) {
  const method = start ? 'addEventListener' : 'removeEventListener'
  window[method]('resize', place)
  document[method]('pointerdown', outside)
  document[method]('keydown', keyboard, true)
}
watch(opened, state => {
  if (state) place()
  listen(state)
})
onBeforeUnmount(() => listen(false))
defineExpose({ close })
</script>

<template>
  <button v-bind="$attrs" ref="anchor" :aria-label="label" :aria-expanded="opened" @click="opened = !opened">
    <slot name="trigger" />
  </button>
  <div v-if="opened" ref="panel" :class="$style.pop" :style="style" role="group" :aria-label="label"
       @focusout="e => { if (e.relatedTarget && !panel?.contains(e.relatedTarget) && e.relatedTarget !== anchor) opened = false }">
    <slot :close="close" />
  </div>
</template>

<style module>
.pop {
  position: fixed; z-index: 40; max-width: calc(100vw - 20px); padding: 6px;
  background: var(--paper); border: 1px solid var(--line); border-radius: 9px;
  box-shadow: var(--raised); color: var(--ink); overflow: auto; font-size: .9rem;
}
</style>

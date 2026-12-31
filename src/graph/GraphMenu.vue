<script setup>
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from '../components/Icon.vue'

const props = defineProps({ menu: Object })
const emit = defineEmits(['close'])
const host = inject('dialogHost')
const panel = ref()

function place() {
  const { x, y } = props.menu
  const el = panel.value
  const gap = parseFloat(getComputedStyle(el).paddingLeft)
  const fit = (point, size, total) => Math.max(gap, point + size + gap <= total ? point : point - size)
  el.style.left = fit(x, el.offsetWidth, innerWidth) + 'px'
  el.style.top = fit(y, el.offsetHeight, innerHeight) + 'px'
  el.querySelector('button').focus({ preventScroll: true })
}
function close() {
  emit('close')
}
function choose(action, event) {
  // Restore a keyboard user's place before the command opens a new surface.
  if (!event.detail) props.menu.opener.focus({ preventScroll: true })
  action.run()
  close()
}
function outside(event) {
  if (!panel.value.contains(event.target)) close()
}
function keydown(event) {
  const items = [...panel.value.querySelectorAll('button')]
  const index = items.indexOf(document.activeElement)
  if (event.key === 'Tab' || event.key === 'Escape') {
    if (event.key === 'Escape') event.preventDefault()
    props.menu.opener.focus({ preventScroll: true })
    close()
    return
  }
  const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  items[(next + items.length) % items.length].focus()
}
watch(() => props.menu, place, { flush: 'post' })
onMounted(() => {
  place()
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('wheel', outside, true)
  window.addEventListener('blur', close)
  window.addEventListener('resize', close)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('wheel', outside, true)
  window.removeEventListener('blur', close)
  window.removeEventListener('resize', close)
})
</script>

<template>
  <Teleport :to="host">
    <section ref="panel" role="menu" :aria-label="menu.title" :class="$style.menu"
             @keydown.stop="keydown" @contextmenu.prevent>
      <header class="ellipsis" :title="menu.title">{{ menu.title }}</header>
      <template v-for="(action, index) in menu.actions" :key="index">
        <button v-if="action" type="button" role="menuitem" class="menu-item" tabindex="-1"
                @click="choose(action, $event)">
          <Icon :name="action.icon" />{{ action.label }}
        </button>
        <hr v-else class="separator" role="separator">
      </template>
    </section>
  </Teleport>
</template>

<style module>
.menu {
  position: fixed; z-index: 50; width: max-content; min-width: 14rem;
  max-width: min(21rem, 96vw); max-height: 94dvh; overflow: auto;
  padding: var(--size-1); border: thin solid var(--line); border-radius: var(--radius-container);
  background: var(--paper); color: var(--ink); box-shadow: var(--raised);
}
.menu header {
  padding: var(--size-2) var(--size-3); color: var(--soft); font: 550 .83rem var(--mono);
}
.menu hr { border: none; margin-block: var(--size-1); }
.menu svg { color: var(--soft); }
.menu button:focus-visible { background: var(--tint); color: var(--accent); outline-offset: 0; }
.menu button:focus-visible svg { color: currentColor; }
</style>

<script setup>
import { inject, onMounted, onBeforeUnmount, ref } from 'vue'
import Icon from './Icon.vue'

defineProps({ title: String, wide: Boolean })
const emit = defineEmits(['close'])
const element = ref()
const dialogHost = inject('dialogHost')
onMounted(() => {
  element.value.showModal()
  element.value.querySelector('[data-autofocus]')?.focus()
})
onBeforeUnmount(() => element.value?.close())

function outside(event) {
  if (event.target !== element.value) return
  const { left, right, top, bottom } = element.value.getBoundingClientRect()
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) emit('close')
}
</script>

<template>
  <Teleport :to="dialogHost">
    <dialog ref="element" :class="[$style.modal, wide && $style.wide]" :aria-label="title"
            @cancel.prevent="emit('close')" @click="outside">
      <header>
        <h2>{{ title }}</h2>
        <button class="btn icon" aria-label="Close dialog" @click="emit('close')"><Icon name="close" :size="19" /></button>
      </header>
      <slot />
    </dialog>
  </Teleport>
</template>

<style module>
.modal {
  width: min(94%, 492px); max-height: 86dvh; color: var(--ink); background: var(--paper);
  border-radius: 12px; border: 1px solid var(--line); padding: 0; box-shadow: var(--raised);
}
.wide { width: min(94%, 610px); }
.modal::backdrop { background: #10131459; backdrop-filter: blur(3px); }
.modal > header {
  padding: 11px 14px 10px 20px; border-bottom: 1px solid var(--line); display: flex;
  align-items: center; justify-content: space-between; gap: 12px; overflow-wrap: anywhere;
  background: var(--paper); position: sticky; top: 0; z-index: 1;
}
</style>

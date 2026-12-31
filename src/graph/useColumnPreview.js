import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { columnTrace } from '../lib/columns'

// A preview is temporary. The saved graph scope, manual card state and
// selector expressions stay untouched when revealing extra resources.
export function useColumnPreview(ws, stage, trace, menu) {
  const field = shallowRef(null)
  const pinned = ref(false)
  const revealed = ref(false)
  let timer, exitTimer

  function resolve({ id, name }, direct = false) {
    return columnTrace(ws.project, id, name, {
      ...ws.filters, excludedIds: ws.selection?.excluded,
    }, direct)
  }
  const path = computed(() => field.value && resolve(field.value))
  const linked = computed(() => new Map(path.value?.items.map(r =>
    [r.id, new Set(r.columns.map(column => column.name))])))

  function clear() {
    clearTimeout(timer)
    clearTimeout(exitTimer)
    field.value = null
    pinned.value = revealed.value = false
  }
  function leave(id, name) {
    if (menu.value || pinned.value || field.value?.id !== id || field.value.name !== name) return
    clearTimeout(timer)
    if (!revealed.value) return clear()
    // Pointerleave precedes pointermove on the adjacent row. Reverting
    // between these events can move a different field under the pointer.
    clearTimeout(exitTimer)
    exitTimer = setTimeout(clear, 65)
  }
  function point(item, name, event, pin = false, row = event.currentTarget) {
    if (trace.value || (!pin && (menu.value || pinned.value || event.pointerType === 'touch'))) return
    const { id } = item
    clearTimeout(exitTimer)
    if (field.value?.id === id && field.value.name === name) {
      if (!pin) return
      if (pinned.value) return clear()
    } else {
      const tile = row.closest('[data-resource]')
      const card = tile.getBoundingClientRect()
      const bounds = stage.value.getBoundingClientRect()
      const rect = row.getBoundingClientRect()
      const keyboard = event.type === 'focus' || event.type === 'keydown' || (event.type === 'click' && !event.detail)
      const touch = event.pointerType === 'touch'
      const x = keyboard || touch ? rect.left + rect.width / 2 : event.clientX
      const y = keyboard || touch ? rect.top + rect.height / 2 : event.clientY
      const zoom = card.width / tile.offsetWidth
      field.value = {
        id, name, zoom, left: touch && bounds.width < 680 ? bounds.width / 2 : x - bounds.left, top: y - bounds.top,
        stacked: bounds.width < 680 || ws.layout === 'vertical',
        rows: item.matchedOnly ? item.columns : null,
        x: (x - card.left) / zoom, y: (y - card.top) / zoom,
        full: tile.hasAttribute('data-full'), scroll: row.parentElement.scrollTop,
      }
    }
    clearTimeout(timer)
    pinned.value = pin
    if (pin) revealed.value = true
    else if (!revealed.value) timer = setTimeout(() => { revealed.value = true }, 300)
  }
  // Keep the target in place while the pointer and focus move into the menu.
  watch(menu, current => {
    clearTimeout(timer)
    clearTimeout(exitTimer)
    if (!current && !pinned.value) clear()
  }, { flush: 'sync' })
  watch([() => ws.focus, () => ws.scope, () => ws.layout, () => ws.selection,
    () => ws.filters], clear, { deep: true })
  watch(() => ws.page, () => { if (!pinned.value) clear() })
  onBeforeUnmount(() => { clearTimeout(timer); clearTimeout(exitTimer) })
  return { field, pinned, revealed, path, linked, resolve, point, leave, clear }
}

<script>
const logo = document.getElementById('lineage-icon').href
const shapes = {
  search: 'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 6 6',
  catalog: 'M3 4h4v16H3zM11 4v16m3-15 4-1 4 15-4 1z',
  lineage: 'M3 9h6v6H3zM15 3h6v6h-6zM15 15h6v6h-6zM9 12h3m3-6h-3v12h3',
  model: 'M3 4h18v16H3zM3 9h18M3 14.5h18M10 9v11',
  table: 'M3 4h18v16H3zM3 9h18M10 9v11',
  view: 'M3 5h18v14H3zM3 10h18M9 10v9',
  ephemeral: 'M6 4H3v5m0 6v5h3m12 0h3v-5m0-6V4h-3m-9 8h6m-3-3v6',
  source: 'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0',
  seed: 'M12 21v-4C12 10 8 8 3 8c0 5 3 8 9 8m0-3C12 7 15 4 21 4c0 5-3 9-9 9',
  snapshot: 'M3 6v6h6M3 12a9 9 0 1 1 3 6M12 7v5l3 2',
  exposure: 'M3 4h18v13H3zM12 17v4M8 21h8M7 13l4-4 3 2 3-4',
  metric: 'M3 18v3M9 13v8M15 16v5M21 10v11M2 12l7-6 6 4 7-7',
  analysis: 'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
  test: 'M8 3h8M10 3v6L3 20h18L14 9V3M7 14h10',
  layer: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  sun: 'M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  moon: 'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  star: 'm12 2 3 6.4 7 .9-5.1 5 1.3 7-6.2-3.4-6.2 3.4 1.3-7-5.1-5 7-.9z',
  folder: 'M2 6a1 1 0 0 1 1-1h6l2 2h10a1 1 0 0 1 1 1v11H2zM2 10h20',
  document: 'M5 3h9l5 5v13H5zM14 3v5h5M9 12h6M9 16h6',
  filter: 'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h3m4 0h11M10 4v4h4V4zM15 10v4h4v-4zM6 16v4h4v-4z',
  close: 'm6 6 12 12M6 18 18 6',
  check: 'M4 12l5 5L20 6',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  down: 'm5 9 7 7 7-7',
  up: 'm5 15 7-7 7 7',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  back: 'M21 12H4m6-6-6 6 6 6',
  plus: 'M12 5v14m-7-7h14',
  minus: 'M5 12h14',
  horizontal: 'M2 12h20m-6-6 6 6-6 6',
  vertical: 'M12 2v20m-6-6 6 6 6-6',
  orthogonal: 'M2 5h9v14h10m-4-4 4 4-4 4',
  fit: 'M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5',
  maximize: 'M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6M3 3l6 6m6 6 6 6m0-18-6 6m-6 6-6 6',
  minimize: 'M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  focus: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 2v5m0 10v5M2 12h5m10 0h5',
  list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  copy: 'M9 8h11v13H9zM15 8V3H4v13h5',
  upload: 'M3 15v5h18v-5M12 15V3M6 9l6-6 6 6',
  download: 'M3 16v4h18v-4M12 3v12M6 9l6 6 6-6',
  date: 'M3 5h18v16H3z M3 10h18 M7 3v4m10-4v4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l4 2',
  panel: 'M3 4h18v16H3zM9 4v16',
  alert: 'M12 2 2 21h20ZM12 9v5m0 3v.1',
  sort: 'M7 3v18m-4-4 4 4 4-4M17 21V3m-4 4 4-4 4 4',
}
</script>

<script setup>
defineProps({
  name: String,
  size: { type: Number, default: 16 },
  filled: Boolean,
})
</script>

<template>
  <img v-if="name === 'logo'" alt="" :src="logo" :width="size" :height="size">
  <svg v-else aria-hidden="true" :width="size" :height="size" viewBox="0 0 24 24" :fill="filled ? 'currentColor' : 'none'"
       stroke="currentColor" stroke-width="1.75"
       stroke-linecap="round" stroke-linejoin="round">
    <path :d="Object.hasOwn(shapes, name) ? shapes[name] : shapes.document" />
  </svg>
</template>

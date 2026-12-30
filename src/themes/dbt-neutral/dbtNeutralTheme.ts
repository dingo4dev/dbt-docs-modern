import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

// dbt Docs uses this orange in its lineage graph. Text needs stronger
// contrast than the saturated mark on light and dark Neutral surfaces.
const dbtOrange = '#ff694b'

export const dbtNeutralTheme = defineTheme({
  name: 'dbt-neutral',
  extends: neutralTheme,
  tokens: {
    '--color-accent': dbtOrange,
    '--color-accent-muted': [dbtOrange + '1a', dbtOrange + '24'],
    '--color-on-accent': 'var(--color-on-light)',
    '--color-text-accent': ['#a63319', '#ffa48e'],
    '--color-icon-accent': 'var(--color-text-accent)',
    '--color-data-categorical-orange': dbtOrange,
  },
  components: {
    'segmented-control-item': {
      selected: { color: 'var(--color-text-accent)' },
    },
  },
})

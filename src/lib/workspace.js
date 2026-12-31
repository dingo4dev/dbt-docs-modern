import { inject, markRaw, onMounted, onUnmounted, provide, reactive, watch } from 'vue'
import { isTest } from './project.js'
import { selectNodes } from './selectors.js'

function get(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem('dbt-docs-' + key) || 'null')
    if (Array.isArray(fallback)) return Array.isArray(value) ? value.filter(v => typeof v === 'string') : fallback
    return typeof value === typeof fallback ? value : fallback
  } catch { return fallback }
}
function put(key, value) {
  try { localStorage.setItem('dbt-docs-' + key, JSON.stringify(value)) } catch { /* private browsing */ }
}

const workspace = Symbol('workspace')
export const useWorkspace = () => inject(workspace)
export const scopes = { direct: 'Direct', related: 'All related', project: 'Full DAG' }
export const layouts = { horizontal: 'Horizontal', vertical: 'Vertical', orthogonal: 'Right angles', layer: 'By layer' }
export const tabs = ['columns', 'code', 'tests', 'dependencies', 'details']
const keyOr = (obj, value, fallback) => Object.hasOwn(obj, value) ? value : fallback

export function provideWorkspace(project, reset) {
  const pref = window.matchMedia('(prefers-color-scheme: dark)')
  const setMode = inject('setMode')
  const state = reactive({
    project: markRaw(project),
    page: 'catalog',
    treeCollapsed: get('tree-collapsed', false),
    focus: project.focus?.id,
    detail: '',
    docsFrom: '',
    tab: 'columns',
    scope: 'direct',
    preset: 'direct',
    selection: null,
    selectorError: '',
    layout: 'horizontal',
    filters: { excluded: [], hidden: false, tests: false },
    dark: get('dark-mode', pref.matches),
    recent: get('recents', []),
    stars: get('favorites', []),
    dialog: '',
    expanded: false,
    favorite(id) {
      state.stars = state.stars.includes(id)
        ? state.stars.filter(k => k !== id) : [...state.stars, id]
      put('favorites', state.stars)
    },
    theme() {
      state.dark = !state.dark
      put('dark-mode', state.dark)
    },
    catalog() { navigate('catalog') },
    back() {
      // A direct link may have no previous page inside this viewer.
      if (state.docsFrom) history.back()
      else navigate('catalog', {}, true)
    },
    docs(id, tab = 'columns') {
      navigate('docs', { id, tab }, state.page === 'docs' && state.detail === id)
    },
    lineage(id = state.focus, scope = state.scope, layout = state.layout) {
      const params = { focus: id, scope, layout }
      if (scope === 'custom' && state.selection) {
        const { select, exclude } = state.selection
        Object.assign(params, { scope: state.preset, select, exclude })
      }
      navigate('lineage', params)
    },
    applySelectors(select, exclude) {
      if (!select && !exclude) {
        state.lineage(state.focus, state.preset)
        return ''
      }
      try {
        state.selection = selection(select, exclude)
      } catch (error) {
        return error.message
      }
      state.lineage(state.focus, 'custom')
      return ''
    },
    center(id) {
      const item = project.byId.get(id)
      if (item && state.filters.excluded.includes(item.kind)) {
        state.filters.excluded = state.filters.excluded.filter(k => k !== item.kind)
      }
      state.lineage(id, 'direct', state.layout === 'layer' ? 'horizontal' : state.layout)
    },
    clearFilters() {
      state.filters = { excluded: [], hidden: false, tests: false }
    },
  })

  function selection(select, exclude) {
    if (state.selection?.select === select && state.selection.exclude === exclude) return state.selection
    return markRaw({ select, exclude, ...selectNodes(project, select, exclude) })
  }

  function navigate(page, params = {}, replace = false) {
    const query = new URLSearchParams(params).toString()
    const hash = '#' + page + (query ? '?' + query : '')
    if (hash !== location.hash) {
      try {
        // Switching tabs replaces the current entry and preserves its origin.
        if (replace) history.replaceState(page === 'docs' ? history.state : null, '', hash)
        else {
          const from = state.page === 'docs' ? project.byId.get(state.detail).title
            : state.page === 'lineage' ? 'Lineage' : 'Catalog'
          history.pushState(page === 'docs' ? { docsFrom: from } : null, '', hash)
        }
      } catch { location.hash = hash }
    }
    route()
  }

  function route() {
    const [name, query] = location.hash.slice(1).split('?')
    const params = new URLSearchParams(query)
    const item = project.byId.get(params.get('id'))
    state.dialog = ''
    if (name !== 'lineage') state.expanded = false
    if (name === 'docs' && item) {
      state.page = 'docs'
      state.detail = item.id
      state.docsFrom = history.state?.docsFrom || ''
      state.tab = tabs.includes(params.get('tab')) ? params.get('tab') : 'columns'
      state.recent = [item.id, ...state.recent.filter(id => id !== item.id)].slice(0, 10)
      put('recents', state.recent)
    } else if (name !== 'lineage' || !project.focus) {
      state.page = 'catalog'
    } else {
      const focus = project.byId.get(params.get('focus')) || project.focus
      state.page = 'lineage'
      if (focus.id !== state.focus && state.filters.excluded.includes(focus.kind)) {
        state.filters.excluded = state.filters.excluded.filter(k => k !== focus.kind)
      }
      if (isTest(focus)) state.filters.tests = true
      if (focus.hidden) state.filters.hidden = true
      state.focus = focus.id
      state.preset = keyOr(scopes, params.get('scope'), 'direct')
      const select = params.get('select')?.trim() || ''
      const exclude = params.get('exclude')?.trim() || ''
      state.selectorError = ''
      try {
        state.selection = select || exclude ? selection(select, exclude) : null
      } catch (error) {
        state.selectorError = error.message
        state.selection = null
      }
      state.scope = state.selection ? 'custom' : state.preset
      state.layout = keyOr(layouts, params.get('layout'), 'horizontal')
    }
    const title = state.page === 'docs' ? item.name : state.page === 'lineage' ? 'Lineage' : 'Catalog'
    document.title = title + ' · ' + project.data.project + ' · Material Docs'
  }

  function keyboard(e) {
    const editing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) state.expanded = false
    if (!document.querySelector('dialog[open]') && ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) ||
      (e.key === '/' && !editing && !e.ctrlKey && !e.metaKey))) {
      e.preventDefault()
      state.dialog = 'search'
    }
  }

  if (reset) navigate('catalog', {}, true)
  else route()
  watch(() => state.treeCollapsed, collapsed => put('tree-collapsed', collapsed))
  watch(() => state.dark, dark => {
    const mode = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = mode
    setMode(mode)
  }, { immediate: true })
  onMounted(() => {
    window.addEventListener('hashchange', route)
    window.addEventListener('keydown', keyboard)
  })
  onUnmounted(() => {
    window.removeEventListener('hashchange', route)
    window.removeEventListener('keydown', keyboard)
  })
  provide(workspace, state)
  return state
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { readProject, embed } from '../scripts/pack.mjs'
import { normalize, mergeColumns, serialize } from '../src/lib/artifacts.js'
import { buildProject, resourceTree, searchItems } from '../src/lib/project.js'
import { scopeItems, dimensions, groupLayers, isFan, fitBounds, anchoredView } from '../src/graph/lineage.js'
import { arrange } from '../src/graph/layout.js'

const project = buildProject(readProject('data'))
const focus = 'model.jaffle_shop.fct_orders'
const filters = { excluded: [], tests: false, hidden: false }

test('complete project index preserves versions and physical column order', () => {
  assert.equal(project.items.length, 49)
  assert.equal(project.edges.length, 52)
  assert.equal(project.unresolved, 0)
  assert.equal(project.focus.id, focus)
  assert.equal(project.focus.tests.length, 11)
  assert.equal(project.focus.columns[0].type, 'NUMBER')
  assert.match(project.focus.columns[0].description, /unique identifier/)
  assert.equal(project.focus.columns.at(-1).name, 'amount')
  assert.equal(searchItems(project.items, 'dim_customers v1')[0].id, 'model.jaffle_shop.dim_customers.v1')
  assert.equal(searchItems(project.items, 'dim_customers v2')[0].id, 'model.jaffle_shop.dim_customers.v2')
  assert.equal(searchItems(project.items, 'fct_orders')[0].id, focus)
  const root = resourceTree(project.items)
  const core = root.children.get('Models').children.get('marts').children.get('core')
  assert.ok(core.items.some(r => r.id === focus))
  assert.equal(core.children.get('intermediate').items.length, 4)
  assert.ok(project.byId.get('source.jaffle_shop.payments.orders').down.some(n => n.hidden))
})

test('portable projects keep catalog warnings without exposing run IDs or warehouse errors', () => {
  const manifest = { nodes: {}, metadata: { invocation_id: 'run-current' } }
  const catalog = { nodes: {}, metadata: { invocation_id: 'run-previous' }, errors: ['private error'] }
  const exported = serialize(normalize(manifest, catalog))
  const data = JSON.parse(exported)
  assert.match(data.catalogWarning, /different dbt run/)
  assert.match(data.catalogWarning, /dbt reported errors/)
  assert.doesNotMatch(exported, /run-current|run-previous|private error/)
  assert.equal(normalize(manifest, { nodes: {}, errors: [] }).catalogWarning, undefined)
  assert.equal(project.data.catalogWarning, undefined)
})

test('mixed case and ambiguous columns do not invent types or lose field descriptions', () => {
  const metadata = { mixed: { description: 'one' }, MiXed: { description: 'two' }, total: {} }
  const cols = mergeColumns(metadata, { MIXED: { type: 'TEXT' }, TOTAL: { type: 'INT' }, new_col: {} })
  assert.equal(cols.length, 5)
  assert.equal(cols.find(c => c.name === 'total').type, 'INT')
  assert.equal(cols.find(c => c.name === 'mixed').type, undefined)
  assert.equal(cols.find(c => c.name === 'MiXed').description, 'two')
  assert.equal(cols.find(c => c.name === 'new_col').type, undefined)
})

test('manifest alone, partial parent maps, duplicate edges and missing dependencies', () => {
  const p = buildProject(normalize({
    nodes: {
      'model.x.a': { name: 'a', columns: { id: { description: 'kept' } }, raw_sql: 'select 1', compiled_sql: 'SELECT 1' },
      'model.x.b': { name: 'b', depends_on: { nodes: ['model.x.a', 'model.x.a', 'model.x.missing'] } },
    },
    parent_map: { 'model.x.a': [] },
  }))
  assert.equal(p.items[0].columns[0].description, 'kept')
  assert.equal(p.items[0].compiled, 'SELECT 1')
  assert.equal(p.edges.length, 1)
  assert.equal(p.unresolved, 1)
  assert.equal(p.items[1].missing[0], 'model.x.missing')
  assert.throws(() => normalize({ metadata: {} }), /manifest/)
})

test('the data script survives HTML markup and JavaScript replacement sequences', () => {
  const value = { sql: '</script><script>notCode()</script> & $& $1 $' }
  assert.ok(!serialize(value).includes('<'))
  const html = embed('<script type="application/json" id="dbt-data">null</script>', value)
  assert.equal(html.match(/<script/g).length, 1)
  assert.deepEqual(JSON.parse(html.slice(html.indexOf('>') + 1, -9)), value)
})

test('resource visibility and grouped edges agree with the sample', () => {
  for (const [mode, n, e] of [['direct', 7, 6], ['related', 11, 11], ['project', 23, 24]]) {
    const graph = scopeItems(project, focus, mode, filters)
    assert.equal(graph.items.length, n)
    assert.equal(graph.edges.length, e)
    assert.equal(isFan(graph, focus), mode === 'direct')
  }
  const all = scopeItems(project, focus, 'project', { ...filters, tests: true, hidden: true })
  assert.equal(all.items.length, 49)
  assert.equal(all.edges.length, 52)
  const groups = groupLayers(scopeItems(project, focus, 'project', filters))
  assert.equal(groups.items.length, 8)
  assert.equal(groups.items.reduce((sum, group) => sum + group.members.length, 0), 23)
  assert.ok(groups.edges.every(e => e.source !== e.target))
})

test('Dagre keeps dependency order, card bounds and stable coordinates', () => {
  for (const r of project.items) {
    for (const mode of ['direct', 'related']) {
      const graph = scopeItems(project, r.id, mode, { ...filters, hidden: r.hidden, tests: r.kind === 'test' })
      for (const vertical of [true, false]) {
        const request = { nodes: graph.items.map(n => dimensions(n, n === r, false)), origin: r.id,
          edges: graph.edges, vertical, fan: isFan(graph, r.id) }
        const { positions, cycles } = arrange(request)
        assert.equal(cycles, false)
        const byId = new Map(positions.map(p => [p.id, p]))
        for (const e of graph.edges) {
          const a = byId.get(e.source), b = byId.get(e.target)
          assert.ok(vertical ? a.y + a.height <= b.y : a.x + a.width <= b.x)
        }
        const view = fitBounds(positions.map(p => ({ position: p, data: p, ...p })), 1280, 650, true)
        for (const [i, p] of positions.entries()) {
          assert.ok(p.x * view.zoom + view.x >= 0 && p.y * view.zoom + view.y >= 0)
          assert.ok((p.x + p.width) * view.zoom + view.x <= 1280)
          assert.ok((p.y + p.height) * view.zoom + view.y <= 650)
          for (const q of positions.slice(i + 1)) {
            assert.ok(p.x + p.width <= q.x || q.x + q.width <= p.x || p.y + p.height <= q.y || q.y + q.height <= p.y)
          }
        }
        if (r.id === focus) assert.deepEqual(arrange(request).positions, positions)
      }
    }
  }
})

test('filtering a zoomed graph keeps the closest remaining card in place', () => {
  const card = (id, x, y) => ({ id, position: { x, y }, width: 226, height: 68, data: {} })
  const before = [card('a', 600, 500), card('b', 400, 260), card('c', 90, 90)]
  const after = [card('a', 300, 20), card('b', 110, 360)]
  const initial = fitBounds(before, 1000, 600, true)
  assert.equal(anchoredView(before, after, initial, 1000, 600, true), null)
  const moved = { x: -130, y: -60, zoom: 1.25 }
  const next = anchoredView(before, after, moved, 1000, 600, true)
  assert.equal(next.zoom, moved.zoom)
  assert.equal(next.x + next.zoom * 110, moved.x + moved.zoom * 400)
  assert.equal(next.y + next.zoom * 360, moved.y + moved.zoom * 260)
  assert.equal(anchoredView(before, [], moved, 1000, 600, true), null)
})

test('cyclic dependencies terminate and produce a diagnostic', () => {
  const p = buildProject(normalize({ nodes: { 'model.a': {}, 'model.b': {} },
    parent_map: { 'model.a': ['model.b'], 'model.b': ['model.a'] } }))
  const graph = scopeItems(p, 'model.a', 'related', filters)
  assert.equal(graph.items.length, 2)
  assert.equal(arrange({ nodes: graph.items.map(n => dimensions(n, false, false)), edges: graph.edges }).cycles, true)
})

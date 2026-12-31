import assert from 'node:assert/strict'
import test from 'node:test'
import { readProject } from '../scripts/pack.mjs'
import { buildProject } from '../src/lib/project.js'
import { columnTrace } from '../src/lib/columns.js'
import { previewGraph, scopeItems } from '../src/graph/lineage.js'
import { selectNodes } from '../src/lib/selectors.js'

const project = buildProject(readProject('data'))
const filters = { hidden: false, excluded: [] }
const trace = (model, name, direct) => columnTrace(project, 'model.jaffle_shop.' + model, name, filters, direct)
const routes = result => result.edges.map(e => [e.source.split('.').at(-1), e.from, e.target.split('.').at(-1), e.to])

test('renamed columns follow SQL through intermediate CTEs, including case-folded catalog names', () => {
  const result = trace('fct_orders', 'order_id')
  assert.deepEqual(routes(result), [
    ['stg_orders', 'order_id', 'fct_orders', 'order_id'],
    ['raw_orders', 'ID', 'stg_orders', 'order_id'],
  ])
  assert.equal(trace('fct_orders', 'order_id', true).edges.length, 1)
  assert.equal(result.edges[1].expression, 'id as order_id')
  assert.deepEqual(routes(trace('dim_customers.v1', 'ID'))[0].slice(1), ['customer_id', 'v1', 'ID'])
  assert.equal(trace('dim_customers.v1', 'email').edges.length, 0)
})

test('conditional aggregates keep both value inputs and the ephemeral boundary', () => {
  const result = trace('fct_orders', 'credit_card_amount')
  assert.equal(result.edges.length, 5)
  assert.ok(result.edges.every(e => e.compiled))
  assert.deepEqual(result.items.find(r => r.name === 'stg_payments').columns.map(c => c.name), ['payment_method', 'AMOUNT'])
  assert.ok(result.items.find(r => r.name === 'order_payments').columns[0].inferred)
  assert.ok(result.edges.some(e => e.expression === 'amount / 100 as amount'))
  assert.ok(!result.edges.some(e => e.from === 'order_id'))
  assert.equal(trace('holiday_orders', 'IS_HOLIDAY').edges.length, 0)
})

test('downstream traversal respects hidden resources and never changes direction at a join', () => {
  const result = trace('stg_orders', 'order_id')
  assert.ok(result.edges.some(e => e.to === 'number_of_orders'))
  assert.ok(!result.items.some(r => r.hidden || r.name === 'order_payments'))
  assert.ok(columnTrace(project, 'model.jaffle_shop.stg_orders', 'order_id', { ...filters, hidden: true })
    .items.some(r => r.name === 'hidden_model'))
})

test('ambiguous same-name parents do not produce inferred links, SQL disambiguates them', () => {
  const build = code => {
    const items = ['a','b'].map(name => ({ id: 'model.ex.' + name, kind: 'model', name, columns: [{ name: 'id' }] }))
    items.push({ id: 'model.ex.result', name: 'result', kind: 'model', refs: items.map(i => i.id),
      columns: [{ name: 'id' }], code })
    return columnTrace(buildProject({ items }), 'model.ex.result', 'id', filters)
  }
  for (const sql of [undefined, 'select id from a join b using(id)', "select 'a.id' as id from a",
    'select id from c', 'select id from a union select id from b', 'select {{ value }} as id from a',
    'select * from a join b using (id)', 'select """']) {
    assert.equal(build(sql).edges.length, 0, sql)
  }
  assert.deepEqual(routes(build('select a.id from a join b on a.id=b.id')), [['a','id','result','id']])
  assert.deepEqual(routes(build("select id from {{ ref('b') }}")), [['b','id','result','id']])
})

test('follow multiple inferred links in both directions without treating them as SQL', () => {
  const items = ['raw', 'enriched', 'cleaned', 'orders'].map((name, i, list) => ({
    id: name, kind: 'model', name, refs: i ? [list[i-1]] : [],
    columns: [{ name: i ? 'id' : 'ID', physical: true }],
    language: i === 3 ? 'sql' : 'python', compiled: i === 3 ? 'select id from cleaned' : '',
  }))
  const project = buildProject({ items })
  const opts = { ...filters, excludedIds: new Set(['enriched']) }
  const downstream = columnTrace(project, 'raw', 'ID', opts)
  const upstream = columnTrace(project, 'orders', 'id', opts)
  assert.deepEqual(downstream.edges.map(e => !!e.inferred), [true, true, false])
  assert.deepEqual(upstream.edges.map(e => e.expression), ['id', undefined, undefined])
  assert.deepEqual(upstream.items.filter(r => r.excluded).map(r => r.id), ['enriched'])
  assert.equal(columnTrace(project, 'enriched', 'id', opts).edges.length, 3)
  assert.equal(columnTrace(project, 'cleaned', 'id', opts, true).edges.length, 2)
  assert.equal(columnTrace(project, 'raw', 'ID', opts, true).edges.length, 1)
})

test('avoid guesses for SQL constants, absent physical columns, and known aliases', () => {
  const items = [
    { id: 'a', kind: 'model', name: 'a', columns: [{ name: 'id' }, { name: 'other' }] },
    { id: 'b', kind: 'model', name: 'b', columns: [{ name: 'id' }], refs: ['a'] },
  ]
  const resolve = code => {
    items[1].code = code
    return columnTrace(buildProject({ items }), 'b', 'id', filters).edges
  }
  assert.equal(resolve('')[0].inferred, true)
  assert.equal(resolve('select 1 as id from a').length, 0)
  assert.equal(resolve('select 1 as id').length, 0)
  assert.equal(resolve('select a.unknown as id from a').length, 0)
  assert.equal(resolve('select other from a').length, 0)
  assert.equal(resolve('select other as id from a')[0].from, 'other')
  items[1].columns.push({ name: 'other', physical: true })
  assert.equal(resolve('').length, 0)
})

test('temporarily reveal an excluded model without mutating the selector result or guessing a join input', () => {
  const id = project.focus.id
  const selection = selectNodes(project, '+fct_orders', 'stg_orders')
  const base = scopeItems(project, id, 'custom', filters, selection)
  const path = columnTrace(project, id, 'order_id', { ...filters, excludedIds: selection.excluded })
  const preview = previewGraph(base, path, path.trace)
  assert.equal(preview.items.length, 6)
  assert.deepEqual(preview.items.filter(r => r.excluded).map(r => r.name), ['stg_orders'])
  assert.equal(preview.edges.filter(e => e.from).length, 2)
  assert.ok(path.edges.every(e => !e.inferred && !e.source.endsWith('.order_payments')))
  assert.equal(base.items.length, 5)
  assert.equal(base.edges.length, 3)
  assert.equal(selection.ids.size, 5)
})

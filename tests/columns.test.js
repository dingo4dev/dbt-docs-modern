import assert from 'node:assert/strict'
import test from 'node:test'
import { readProject } from '../scripts/pack.mjs'
import { buildProject } from '../src/lib/project.js'
import { columnTrace } from '../src/lib/columns.js'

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

test('no same-name links for missing SQL, ambiguous inputs, literals, unsupported or unrelated queries', () => {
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

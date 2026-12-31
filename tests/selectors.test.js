import assert from 'node:assert/strict'
import test from 'node:test'
import { readProject } from '../scripts/pack.mjs'
import { buildProject } from '../src/lib/project.js'
import { resourceSelector, scopeSelector, selectNodes } from '../src/lib/selectors.js'
import { scopeItems } from '../src/graph/lineage.js'

const project = buildProject(readProject('data'))
const filters = { hidden: false, tests: false, excluded: [] }
const scope = (select, exclude = '') => scopeItems(project, project.focus.id, 'custom', filters,
  selectNodes(project, select, exclude))
const names = (...args) => scope(...args).items.map(item => item.name)

test('custom selectors run over the project, then apply exclusions and visibility', () => {
  assert.deepEqual(names('1+fct_orders'), ['fct_orders', 'order_payments', 'stg_orders'])
  assert.equal(names('+fct_orders').length, 6)
  assert.equal(names('+fct_orders', 'raw_payments').length, 5)
  const result = scope('+fct_orders', 'stg_orders')
  assert.equal(result.items.length, 5)
  assert.equal(result.edges.length, 3)
  assert.equal(names('', 'stg_*').length, 20)
  assert.equal(names('nothing_matches').length, 0)
  assert.equal(names('package:jaffle_shop').length, 23)
  assert.equal(names('path:models/staging').length, 5)
  assert.deepEqual(names('source:payments'), ['payments.orders', 'payments.tagged_source'])
  assert.deepEqual(names('source:jaffle_shop.payments.ord?rs'), ['payments.orders'])
  assert.deepEqual(names('tag:hourly'), ['stg_customers', 'stg_orders', 'stg_payments'])
})

test('unions, intersections, wildcards and qualified versions compose', () => {
  assert.deepEqual(names('stg_*,tag:hourly fct_orders', 'stg_*mers stg_pay*'), ['fct_orders', 'stg_orders'])
  assert.deepEqual(names('path:models/staging,tag:hourly'), names('stg_*'))
  assert.deepEqual(names('models/staging/*.sql'), names('stg_*'))
  assert.deepEqual(names('dim_customers'), ['dim_customers v1', 'dim_customers v2'])
  assert.deepEqual(names('dim_customers.v2'), ['dim_customers v2'])
  assert.deepEqual(names('fqn:jaffle_shop.marts.core.fct_orders'), ['fct_orders'])
  assert.deepEqual(names('fct_orders,stg_*'), [])
})

test('graph operators handle branching and cycles without reversing at joins', () => {
  const project = buildProject({ items: [
    ['a'], ['b', 'a'], ['c', 'b', 'other'], ['other', 'root'], ['root'], ['x', 'y'], ['y', 'x'],
  ].map(([id, ...refs]) => ({ id, name: id, kind: 'model', refs })) })
  const ids = spec => [...selectNodes(project, spec, '').ids].sort()
  assert.deepEqual(ids('a+1'), ['a', 'b'])
  assert.deepEqual(ids('a+2'), ['a', 'b', 'c'])
  assert.deepEqual(ids('1+b+1'), ['a', 'b', 'c'])
  assert.deepEqual(ids('+b+'), ['a', 'b', 'c'])
  assert.deepEqual(ids('@b'), ['a', 'b', 'c', 'other', 'root'])
  assert.deepEqual(ids('@x'), ['x', 'y'])
})

test('invalid expressions are distinct from valid empty results', () => {
  for (const spec of ['+', '@', '@a+', 'tag:', 'tag:x,,name', 'bad:abc', 'foo+oops', '++foo']) {
    assert.throws(() => scope(spec), /selector/i, spec)
    assert.throws(() => scope('*', spec), /selector/i, spec)
  }
})

test('context actions preserve the active scope and target only the clicked resource', () => {
  const focus = project.focus.id
  const excluded = project.byId.get('model.jaffle_shop.stg_orders')
  const value = resourceSelector(project, excluded)
  assert.equal(value, 'stg_orders')
  for (const preset of ['direct', 'related', 'project']) {
    const before = scopeItems(project, focus, preset, filters)
    const selector = scopeSelector({ project, focus, scope: preset })
    assert.deepEqual(scope(selector, value).items, before.items.filter(r => r !== excluded))
  }
  assert.equal(scopeSelector({ selection: { select: 'stg_*,tag:hourly' } }), 'stg_*,tag:hourly')
  const version = project.byId.get('model.jaffle_shop.dim_customers.v2')
  assert.deepEqual(names(resourceSelector(project, version)), [version.name])
  const duplicate = buildProject({ items: ['a', 'b'].map(pkg => ({
    name: 'sales', id: 'model.' + pkg + '.sales', kind: 'model', package: pkg,
  })) })
  assert.equal(resourceSelector(duplicate, duplicate.items[0]), 'model.a.sales')
  assert.equal(resourceSelector(duplicate, { name: 'sales*', id: 'x,all' }), null)
})

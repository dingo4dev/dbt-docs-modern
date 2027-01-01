import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'

// Test a real HTTP origin serving two projects. A viewer deployed below the
// root must only request artifacts adjacent to its own HTML.
export async function checkHosted(browser, file, saved) {
  const html = readFileSync(file, 'utf8')
  assert.match(html, /id="dbt-data">null<\/script>/, 'the default index must not embed a sample project')
  assert.ok(!html.includes('model.jaffle_shop.'), 'the sample manifest must stay out of the viewer')
  const base = '/docs/teams/finance/'
  const id = 'model.finance.sales'
  const field = 'sale_id'
  const manifest = {
    metadata: { project_name: 'finance' },
    nodes: {
      'model.finance.orders': { name: 'orders', columns: { id: {} } },
      [id]: { name: 'sales', depends_on: { nodes: ['model.finance.orders'] },
        columns: { [field]: { description: 'Business key' } },
        compiled_code: 'select id as sale_id from orders' },
    },
  }
  const catalog = { nodes: { [id]: { columns: { SALE_ID: { type: 'BIGINT' } } } } }
  const routes = new Map([
    [base, html], [base + 'index.html', html],
    [base + 'manifest.json', JSON.stringify(manifest)],
    [base + 'catalog.json', JSON.stringify(catalog)],
    ['/manifest.json', readFileSync('data/manifest.json', 'utf8')],
    ['/catalog.json', readFileSync('data/catalog.json', 'utf8')],
  ])
  const requests = []
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    const body = routes.get(path)
    if (path.endsWith('.json')) requests.push(req.url)
    if (!body || typeof body === 'number') {
      res.writeHead(body || 404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': body.startsWith('<') ? 'text/html' : 'application/json',
      // Even a server with long-lived caching should pick up regenerated JSON.
      'Cache-Control': path.endsWith('.json') ? 'max-age=86400' : 'no-store',
    })
    res.end(body)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const page = await browser.newPage()
  const errors = []
  page.setDefaultTimeout(7000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) errors.push(req.url())
  })
  const button = name => page.getByRole('button', { name, exact: true })
  const docs = page.locator('article')
  const root = origin + base
  try {
    await page.goto(root)
    await page.getByLabel('Filter catalog').waitFor()
    assert.equal(await page.title(), 'Catalog · finance · dbtv')
    await page.getByText('dbtv', { exact: true }).waitFor()
    assert.equal(await page.locator('[data-resource]').count(), 0)
    requests.length = 0
    await page.goto(root + 'index.html?release=1#docs?id=' + id)
    await docs.getByText('BIGINT', { exact: true }).waitFor()
    await page.getByLabel('Project tree', { exact: true }).getByRole('button', { name: 'sales' }).waitFor()
    await docs.getByText('Business key', { exact: true }).waitFor()
    assert.equal(await button('Project files').innerText(), 'finance')
    assert.deepEqual(requests.slice().sort(), [base + 'catalog.json', base + 'manifest.json'])
    await button('Show lineage').click()
    await button('Trace sales.sale_id').click()
    await button('Full trace').click()
    await button('Trace orders.id').waitFor()
    await page.getByText(/2 resources · 1 column link/).waitFor()
    await button('Project files').click()
    const pending = page.waitForEvent('download')
    await button('Save HTML').click()
    await (await pending).saveAs(saved)

    // Update the artifacts in place, keeping exactly the same index.html.
    manifest.metadata.project_name = 'finance_v2'
    catalog.nodes[id].columns.SALE_ID.type = 'DECIMAL'
    routes.set(base + 'manifest.json', JSON.stringify(manifest))
    routes.set(base + 'catalog.json', JSON.stringify(catalog))
    await page.reload()
    await button('Open docs').click()
    await docs.getByText('DECIMAL', { exact: true }).waitFor()
    assert.equal(await button('Project files').innerText(), 'finance_v2')

    // An explicit saved snapshot must stay pinned even on a host with other JSON.
    const previous = requests.length
    routes.set(base + 'saved.html', readFileSync(saved, 'utf8'))
    await page.goto(root + 'saved.html#docs?id=' + id)
    await docs.getByText('BIGINT', { exact: true }).waitFor()
    assert.equal(await button('Project files').innerText(), 'finance')
    assert.equal(requests.length, previous)

    routes.delete(base + 'manifest.json')
    routes.set(base + 'metadata.json', JSON.stringify(manifest))
    await page.goto(root + '#docs?id=' + id)
    await docs.getByText('DECIMAL', { exact: true }).waitFor()
    manifest.metadata.invocation_id = 'new-run'
    routes.set(base + 'metadata.json', JSON.stringify(manifest))
    routes.set(base + 'catalog.json', JSON.stringify({ ...catalog, metadata: { invocation_id: 'old-run' } }))
    await page.reload()
    await docs.getByText('DECIMAL', { exact: true }).waitFor()
    await button('Project files').click()
    await page.getByText(/catalog comes from a different dbt run/).waitFor()
    routes.delete(base + 'catalog.json')
    await page.reload()
    await docs.getByText('Business key', { exact: true }).waitFor()
    await button('Project files').click()
    await page.getByText(/Manifest only/).waitFor()
    routes.set(base + 'catalog.json', '{bad json')
    await page.reload()
    await button('Project files').click()
    await page.getByText(/Could not read catalog.json/).waitFor()

    routes.delete(base + 'metadata.json')
    routes.set(base + 'manifest.json', html) // common fallback on static hosts
    await page.reload()
    await page.getByRole('alert').filter({ hasText: 'No manifest.json' }).waitFor()
    await button('Open project').waitFor()
    routes.set(base + 'manifest.json', 403)
    await page.reload()
    await page.getByRole('alert').filter({ hasText: 'HTTP 403' }).waitFor()
    routes.set(base + 'manifest.json', 'broken')
    await page.reload()
    await page.getByRole('alert').filter({ hasText: 'Could not read manifest.json' }).waitFor()
    assert.ok(requests.every(path => path.startsWith(base)), 'project boundaries must be respected')
    assert.deepEqual(errors, [])
    console.log('Hosted drop-in, nested URLs, refreshed JSON, metadata alias, catalog fallback and pinned exports passed')
  } finally {
    await page.close()
    server.close()
    await once(server, 'close')
  }
}

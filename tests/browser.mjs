// Run against the sample production build, copied alone to a fresh directory.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = mkdtempSync(join(tmpdir(), 'material-docs-'))
const file = join(folder, 'index.html')
const saved = join(folder, 'copy.html')
copyFileSync('dist/index.html', file)
assert.deepEqual(readdirSync(folder), ['index.html'])
const url = pathToFileURL(file).href
const chrome = [process.env.CHROME_PATH, process.env.ProgramFiles + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
const browser = await chromium.launch({ executablePath: chrome, headless: true })
const errors = [], external = []
const card = (page, name) => page.locator('[data-resource$=".' + name + '"]')
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const graph = page => page.locator('section[aria-label="Lineage workspace"]')
const coords = page => graph(page).locator('.vue-flow__viewport').evaluate(el => el.style.transform)
const modal = page => page.locator('dialog[open]')
const json = (name, data) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })

async function open(options = {}, location = url) {
  const page = await browser.newPage({ viewport: { width: 1380, height: 840 }, offline: true, ...options })
  page.setDefaultTimeout(6500)
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => {
    if (!r.url().startsWith('blob:') && !r.url().startsWith('data:') && r.url() !== location.split('#')[0]) external.push(r.url())
  })
  await page.goto(location)
  return page
}

async function checkGraph(page, nodes, edges) {
  await page.waitForFunction(([n, e]) => {
    const el = document.querySelector('[aria-label="Lineage workspace"]:not([inert])')
    return el && el.querySelector('[aria-busy=false]') &&
      el.querySelectorAll('[data-resource]').length === n && el.querySelectorAll('.vue-flow__edge-path').length === e
  }, [nodes, edges])
  await page.waitForFunction(() => {
    const rect = document.querySelector('.vue-flow').getBoundingClientRect()
    return [...document.querySelectorAll('[data-resource]')].every(el => {
      const r = el.getBoundingClientRect()
      return r.width && r.left >= rect.left-1 && r.right <= rect.right+1 && r.top >= rect.top-1 && r.bottom <= rect.bottom+1
    })
  })
  const issues = await graph(page).evaluate(root => {
    const list = [...root.querySelectorAll('[data-resource]')].map(el => el.getBoundingClientRect())
    const issues = []
    for (const [i, r] of list.entries()) {
      if (list.slice(i + 1).some(s => s.left < r.right - 1 && s.right > r.left + 1 && s.top < r.bottom - 1 && s.bottom > r.top + 1)) issues.push('cards intersect')
    }
    for (const path of root.querySelectorAll('.vue-flow__edge-path')) {
      const length = path.getTotalLength()
      if (!path.getAttribute('marker-end') || !length) issues.push('missing arrow or path')
      // Long dependencies must pass through the channels between cards.
      // Sample the actual rendered route in the same coordinates as the DOM.
      if (list.length > 100) continue
      const matrix = path.getScreenCTM()
      for (let at = 5; at < length - 5; at += 6) {
        const { x, y } = path.getPointAtLength(at).matrixTransform(matrix)
        if (list.some(b => x > b.left + 1 && x < b.right - 1 && y > b.top + 1 && y < b.bottom - 1)) {
          issues.push('edge crosses a resource card · ' + path.getAttribute('d'))
          break
        }
      }
    }
    return issues
  })
  assert.deepEqual(issues, [])
}

async function drag(page, x, y, dx, dy) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 8 })
  await page.mouse.up()
}

async function desktop() {
  const page = await open()
  await checkGraph(page, 7, 6)
  assert.ok(await page.evaluate(() => {
    const mark = document.querySelector('header img')
    return mark?.naturalWidth > 0 && mark.src.startsWith('data:image/svg+xml') &&
      mark.src === document.querySelector('link[rel="icon"]').href
  }), 'inline header icon and favicon must match')
  const first = card(page, 'fct_orders')
  assert.match(await first.innerText(), /bank_transfer_amount/)
  const a = await first.boundingBox()
  await drag(page, a.x + 40, a.y + 34, 26, 21)
  const b = await first.boundingBox()
  assert.ok(b.x > a.x + 15 && b.y > a.y + 10, 'drag should reposition the node')
  const start = await coords(page)
  await drag(page, 48, 290, 60, 25)
  const panned = await coords(page)
  assert.notEqual(panned, start)
  await click(page, 'Zoom in')
  await page.waitForFunction(t => document.querySelector('.vue-flow__viewport').style.transform !== t, panned)
  const transform = await coords(page)
  await card(page, 'stg_orders').click()
  await click(page, 'Open docs')
  await page.getByRole('heading', { name: 'stg_orders' }).waitFor()
  await click(page, 'Code')
  await click(page, 'Compiled')
  await page.locator('pre code').waitFor()
  await click(page, 'Back to Lineage')
  await first.waitFor()
  assert.equal(await coords(page), transform, 'viewport on Back')
  assert.equal(await card(page, 'stg_orders').getAttribute('data-selected'), 'true')
  await click(page, 'Reset layout')
  await page.waitForFunction(left => Math.abs(document.querySelector('[data-resource$=".fct_orders"]').getBoundingClientRect().left - left) < 1, a.x)
  await click(page, 'All related')
  await checkGraph(page, 11, 11)
  await click(page, 'Full DAG')
  await checkGraph(page, 23, 24)
  for (const layout of ['Vertical', 'Right angles', 'Horizontal']) {
    await click(page, 'Graph layout')
    await click(page, layout)
    await checkGraph(page, 23, 24)
    const from = await card(page, 'raw_orders').boundingBox()
    const to = await card(page, 'stg_orders').boundingBox()
    assert.ok(layout === 'Vertical' ? to.y > from.y : to.x > from.x)
    if (layout === 'Right angles') assert.equal(await page.locator('.vue-flow__edge-path[d*="C"]').count(), 0)
  }
  await click(page, 'Graph filters')
  await page.getByLabel('Show tests').check()
  await page.getByLabel('Show hidden').check()
  await page.keyboard.press('Escape')
  await checkGraph(page, 49, 52)
  await click(page, 'Graph filters')
  await click(page, 'Reset filters')
  await page.keyboard.press('Escape')
  await checkGraph(page, 23, 24)
  await click(page, 'Graph layout')
  await click(page, 'By layer')
  await page.locator('[data-resource="layer-Staging"]').click()
  await click(page, 'Explore layer')
  await modal(page).getByText('stg_orders', { exact: true }).click()
  await modal(page).waitFor({ state: 'hidden' })
  await checkGraph(page, 7, 6)
  assert.equal(await card(page, 'stg_orders').getAttribute('data-selected'), 'true')
  await click(page, 'Connections')
  await modal(page).getByText('fct_orders', { exact: true }).click()
  await modal(page).waitFor({ state: 'hidden' })
  await checkGraph(page, 7, 6)
  await click(page, 'Fullscreen')
  await click(page, 'All related')
  await button(page, 'Exit fullscreen').waitFor()
  await page.keyboard.press('Escape')
  await button(page, 'Fullscreen').waitFor()
  await click(page, 'Direct')
  await checkGraph(page, 7, 6)
  await click(page, 'Collapse columns for fct_orders')
  await button(page, 'Expand columns for fct_orders').waitFor()
  await click(page, 'Expand columns for fct_orders')
  await button(page, 'Collapse columns for fct_orders').waitFor()
  await page.locator('.vue-flow__node[data-id$=".stg_orders"]').focus()
  await page.keyboard.press('Space')
  assert.equal(await card(page, 'stg_orders').getAttribute('data-selected'), 'true')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'stg_orders' }).waitFor()
  await page.goBack()
  await checkGraph(page, 7, 6)
  console.log('Graph navigation, gestures, scopes, filters and layout switches passed')

  await page.keyboard.press('Control+k')
  await modal(page).getByRole('searchbox').fill('fct_orders')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'fct_orders', exact: true }).waitFor()
  const id = page.getByRole('row').filter({ hasText: 'This is a unique identifier for an order' })
  assert.match(await id.innerText(), /NUMBER/)
  await click(page, 'Favorite fct_orders')
  await click(page, 'Code')
  assert.match(await page.locator('pre code').innerText(), /ref\(/)
  await click(page, 'Compiled')
  assert.doesNotMatch(await page.locator('pre code').innerText(), /ref\(/)
  await click(page, 'Copy code')
  await page.getByText(/Copied|Selected ·/).waitFor()
  await page.getByRole('button', { name: /^Tests/ }).click()
  assert.equal(await page.getByRole('button', { name: /not_null/ }).count(), 7)
  await page.getByRole('button', { name: /^Dependencies/ }).click()
  await page.getByText('Upstream · 2').waitFor()
  await page.getByText('Downstream · 4').waitFor()
  await page.locator('article').getByText('stg_orders', { exact: true }).click()
  await page.getByRole('heading', { name: 'stg_orders' }).waitFor()
  await click(page, 'Code')
  await click(page, 'Back to fct_orders')
  await page.getByRole('heading', { name: 'fct_orders', exact: true }).waitFor()
  await page.getByText('Upstream · 2').waitFor()
  await click(page.getByRole('navigation', { name: 'Workspace' }), 'Catalog')
  const table = page.locator('table[aria-label="Catalog resources"] tbody')
  await page.getByRole('button', { name: /^Favorites/ }).click()
  assert.equal(await table.locator('tr').count(), 1)
  await page.getByRole('button', { name: /^All resources/ }).click()
  await page.getByLabel('Filter catalog').fill('dim_customers')
  assert.equal(await table.getByText(/^dim_customers v[12]$/).count(), 2)
  await table.getByText('dim_customers v2', { exact: true }).click()
  await click(page, 'Back to Catalog')
  await page.getByLabel('Filter catalog').waitFor()
  assert.equal(await page.getByLabel('Filter catalog').inputValue(), 'dim_customers')
  await page.goForward()
  await page.getByRole('heading', { name: 'dim_customers v2', exact: true }).waitFor()
  await button(page, 'Back to Catalog').press('Enter')
  await page.getByLabel('Filter catalog').waitFor()
  await page.getByLabel('Filter catalog').fill('')
  await click(page, 'Catalog filters')
  await page.getByLabel('hourly').check()
  await page.keyboard.press('Escape')
  assert.equal(await table.locator('tr').count(), 3)
  await click(page, 'Clear filters')
  await click(page, 'Sort and group')
  await click(page, 'Schema')
  await page.keyboard.press('Escape')
  assert.ok(await table.count() > 1)
  await page.getByRole('complementary').getByText('dim_customers v1').click()
  await page.getByRole('heading', { name: 'dim_customers v1' }).waitFor()
  await click(page, 'Show lineage')
  await checkGraph(page, 2, 1)
  const address = page.url()
  const model = page.locator('[data-resource="model.jaffle_shop.dim_customers.v1"]')
  const previewHeight = (await model.boundingBox()).height
  await click(page, 'View all 10 columns')
  await model.getByText('total_order_amount', { exact: true }).waitFor()
  assert.ok((await model.boundingBox()).height > previewHeight)
  assert.equal(page.url(), address, 'viewing every column stays in lineage')
  await checkGraph(page, 2, 1)
  await click(page, 'Show fewer columns')
  await button(page, 'View all 10 columns').waitFor()
  assert.equal(await model.getByText('total_order_amount', { exact: true }).count(), 0)
  await page.keyboard.press('Control+k')
  await modal(page).getByRole('searchbox').fill('payments.orders')
  await page.keyboard.press('Shift+Enter')
  await checkGraph(page, 1, 0)
  await page.getByText('No other resources in this view').waitFor()
  await click(page, 'Use dark mode')
  await page.reload()
  await checkGraph(page, 1, 0)
  await button(page, 'Use light mode').waitFor()
  await page.close()
  console.log('Search, SQL, model versions, columns, tests, persisted theme and catalog passed')
}

async function mobile() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark' })
  await checkGraph(page, 7, 6)
  assert.ok(await card(page, 'count_active_customers').locator('strong').evaluate(el =>
    el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1))
  await button(page, 'Expand columns for stg_orders').tap()
  await button(page, 'Collapse columns for stg_orders').waitFor()
  await checkGraph(page, 7, 6)
  await button(page, 'Collapse columns for stg_orders').tap()
  await card(page, 'stg_orders').tap()
  await button(page, 'Focus here').tap()
  await checkGraph(page, 7, 6)
  await button(page, 'Open docs').tap()
  await page.getByRole('heading', { name: 'stg_orders' }).waitFor()
  await button(page, 'Back to Lineage').tap()
  await checkGraph(page, 7, 6)
  await button(page.getByRole('navigation', { name: 'Workspace' }), 'Catalog').tap()
  await button(page, 'Browse project tree').tap()
  await page.getByRole('complementary').getByText('fct_orders').tap()
  await button(page, 'Show lineage').tap()
  for (const width of [320, 414, 720, 980, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    await page.waitForTimeout(180)
    await checkGraph(page, 7, 6)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.close()
  console.log('Mobile touch, column expansion, tree and resizing passed')
}

async function directLink() {
  const page = await open({}, url + '#docs?id=model.jaffle_shop.fct_orders')
  await click(page, 'Code')
  await click(page, 'Back to Catalog')
  await page.getByLabel('Filter catalog').waitFor()
  assert.equal(page.url(), url + '#catalog')
  await page.close()
  console.log('Back arrow passed for lineage, catalog, dependencies and direct links')
}

async function largeProject() {
  const page = await open({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(30000)
  const name = i => 'report_' + String(i).padStart(4, '0')
  const id = i => 'model.scale.' + name(i)
  const nodes = {}
  for (let i = 0; i < 1000; i++) {
    const parents = i < 50 ? [] : [id(i - 50)]
    if (i >= 50 && i % 3 === 0 && i % 50 !== 49) parents.push(id(i - 49))
    nodes[id(i)] = { name: name(i), depends_on: { nodes: parents }, columns: { report_id: { data_type: 'NUMBER' } } }
  }
  await click(page, 'Project files')
  await page.locator('input[type=file]').setInputFiles(json('manifest.json', { nodes }))
  await page.locator('[data-resource^="model.scale."]').first().waitFor()
  const start = Date.now()
  await click(page, 'Full DAG')
  await checkGraph(page, 1000, 1260)
  const elapsed = Date.now() - start
  assert.equal(await page.locator('.vue-flow__node').count(), 0)
  await card(page, name(500)).click()
  await page.locator('.vue-flow__node [data-selected="true"][data-resource="' + id(500) + '"]').waitFor()
  assert.ok(await page.locator('.vue-flow__node').count() < 100, 'only mount cards in the viewport')
  const zoom = button(page, 'Zoom to 100%')
  const previous = await zoom.innerText()
  await click(page, 'Expand columns for ' + name(500))
  await card(page, name(500)).getByText('report_id', { exact: true }).waitFor()
  assert.equal(await zoom.innerText(), previous, 'expanding a resource should keep the zoomed view')
  await click(page, 'Fit graph')
  await checkGraph(page, 1000, 1260)
  await click(page, 'View resource list')
  await modal(page).getByRole('searchbox').fill(name(367))
  await modal(page).getByText(name(367), { exact: true }).click()
  await page.locator('.vue-flow__node [data-selected="true"][data-resource="' + id(367) + '"]').waitFor()
  await click(page, 'Focus here')
  await page.locator('[data-resource="' + id(367) + '"][data-selected="true"] [aria-expanded="true"]').waitFor()
  assert.ok(await graph(page).locator('[data-resource]').count() < 10)
  await page.close()
  console.log('1,000 nodes, 1,260 links, detail zoom, list jump and refocus passed · overview check', elapsed, 'ms')
}

async function portable() {
  const page = await open()
  const picker = page.locator('input[type=file]')
  await click(page, 'Project files')
  await picker.setInputFiles(json('catalog.json', { nodes: {} }))
  await page.getByRole('alert').waitFor()
  const code = "select '</script><script>document.title=42</script> & $&' as value"
  const single = { metadata: { project_name: 'sample_two' }, nodes: {
    'model.two.example': { name: 'example', raw_sql: code, columns: { value: { description: 'text' } } }
  } }
  await picker.setInputFiles(json('manifest.json', single))
  await checkGraph(page, 1, 0)
  await click(page, 'Project files')
  await picker.setInputFiles([json('catalog.json', { nodes: { 'model.two.example': { columns: { VALUE: { type: 'TEXT' } } } } }),
    json('manifest.json', single)])
  await modal(page).waitFor({ state: 'hidden' })
  await click(page, 'Project files')
  const pending = page.waitForEvent('download')
  await click(page, 'Save HTML')
  const download = await pending
  await download.saveAs(saved)
  const copy = readFileSync(saved, 'utf8')
  assert.ok(!copy.includes('model.jaffle_shop.'), 'old project leaked into the export')
  const other = await open({}, pathToFileURL(saved).href)
  await checkGraph(other, 1, 0)
  await click(other, 'Open docs')
  await other.locator('article').getByText('TEXT', { exact: true }).waitFor()
  await click(other, 'Code')
  assert.equal(await other.locator('pre code').textContent(), code)
  await other.close()
  await page.close()
  console.log('Manifest-only import, invalid catalog, project replacement and isolated HTML round trip passed')
}

try {
  await desktop()
  await mobile()
  await directLink()
  await portable()
  await largeProject()
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('Offline Chromium', browser.version(), '· no external requests or uncaught page errors')
} finally {
  if (errors.length || external.length) console.error(errors, external)
  await browser.close()
  for (const path of [file, saved]) if (existsSync(path)) unlinkSync(path)
  rmdirSync(folder)
}

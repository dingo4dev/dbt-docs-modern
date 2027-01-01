// Test the built index as a hosted replacement and an offline file.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { checkHosted } from './hosted.mjs'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = mkdtempSync(join(tmpdir(), 'dbtv-'))
const file = join(folder, 'index.html')
const saved = join(folder, 'copy.html')
assert.deepEqual(readdirSync('dist'), ['index.html'], 'the build ships only dist/index.html')
const viewer = readFileSync('dist/index.html', 'utf8')
assert.ok(Buffer.byteLength(viewer) < 1024 * 1024, 'the reusable viewer must be smaller than 1 MiB')
const licenses = JSON.parse(viewer.match(/id="licenses">([^<]+)<\/script>/)[1])
for (const name of ['dbtv\n\nMIT License', '@astryxdesign/core', 'Figtree', '@dagrejs/dagre', 'react', 'vue', '@xyflow/vue']) {
  assert.ok(licenses.includes(name), 'the viewer must ship a notice for ' + name)
}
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
  .or(page.getByRole('radio', { name, exact: true }))
const click = (page, name) => button(page, name).click()
const graph = page => page.locator('section[aria-label="Lineage workspace"]')
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: true })
async function checkOpaqueCards(page) {
  const ordinary = graph(page).locator('[data-resource]:not([data-excluded])')
  assert.ok(await ordinary.evaluateAll(cards => cards.length && cards.every(el =>
    getComputedStyle(el).opacity === '1' && getComputedStyle(el.querySelector('header')).opacity === '1')),
  'only excluded resources may fade')
}
async function catalogToLineage(page) {
  await page.getByRole('table', { name: 'Catalog resources' }).waitFor()
  await click(page.getByRole('navigation', { name: 'Workspace' }), 'Lineage')
}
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

// Resolve both ends from the rendered SVG and the positions of the column
// buttons. A correct link count alone would miss arrows drawn at card headers.
async function checkColumnLinks(page, expected, stacked = false) {
  const actual = await graph(page).evaluate((root, stacked) => {
    const selector = root.querySelector('button[aria-label="Clear pin"]') ? '[data-linked]' : '[data-field]'
    const fields = [...root.querySelectorAll(selector)].map(el => ({
      name: el.getAttribute('aria-label').slice('Trace '.length),
      rect: el.getBoundingClientRect(),
    }))
    return [...root.querySelectorAll('.vue-flow__edge-path[data-column-link]')].map(path => {
      const end = (at, side) => {
        const { x, y } = path.getPointAtLength(at).matrixTransform(path.getScreenCTM())
        return fields.find(({ rect }) => {
          const distance = stacked ? Math.min(Math.abs(rect.left - x), Math.abs(rect.right - x)) : Math.abs(rect[side] - x)
          return distance < 8 && Math.abs(rect.top + rect.height / 2 - y) < 1.5
        })?.name || 'unattached'
      }
      return end(0, 'right') + ' -> ' + end(path.getTotalLength(), 'left')
    })
  }, stacked)
  assert.deepEqual(actual.sort(), [...expected].sort())
}

async function checkScope(page) {
  const scope = page.getByRole('radiogroup', { name: 'Lineage scope' })
  await scope.waitFor()
  const clipped = await scope.evaluate(host => [...host.querySelectorAll('button,button *')]
    .some(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis'))
  assert.equal(clipped, false, 'scope labels should fit')
  const active = scope.getByRole('radio', { checked: true })
  assert.equal(await active.innerText(), 'Direct')
  assert.notEqual(await active.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)')
}

async function checkTheme(page, mode) {
  const theme = page.locator('[data-astryx-theme="dbt-neutral"][data-astryx-scheme="' + mode + '"]').first()
  await theme.waitFor({ state: 'attached' })
  const orange = 'rgb(255, 105, 75)'
  assert.match(await graph(page).evaluate(el => getComputedStyle(el).fontFamily), /Figtree/)
  assert.ok(await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some(f => f.family.includes('Figtree') && f.status === 'loaded')
  }), 'Figtree must be available offline')
  const action = button(page, 'Open docs')
  assert.equal(await action.evaluate(el => getComputedStyle(el).backgroundColor), orange)
  assert.equal(await graph(page).locator('[data-resource][data-selected=true]').evaluate(el => getComputedStyle(el).borderColor), orange)
  assert.equal(await page.locator('header nav [aria-current]').evaluate(el => getComputedStyle(el, '::after').backgroundColor), orange)
}

async function traceColumns(page) {
  const initial = await coords(page)
  const location = page.url()
  await button(page, 'Trace fct_orders.order_id').press('Enter')
  await click(page, 'Full trace')
  await checkGraph(page, 3, 2)
  const orders = ['raw_orders.ID -> stg_orders.order_id', 'stg_orders.order_id -> fct_orders.order_id']
  await checkColumnLinks(page, orders)
  await page.getByLabel('Direct only').check()
  await checkGraph(page, 2, 1)
  await checkColumnLinks(page, [orders[1]])
  await page.getByLabel('Direct only').uncheck()
  await checkGraph(page, 3, 2)
  await click(page, 'Trace stg_orders.order_id')
  await checkGraph(page, 7, 6)
  assert.equal(await graph(page).locator('path[data-inferred]').count(), 1)
  await click(page, 'Back to graph')
  await click(page, 'Clear pin')
  await checkGraph(page, 7, 6)
  assert.equal(await coords(page), initial)
  assert.equal(await card(page, 'fct_orders').getAttribute('data-selected'), 'true')
  assert.equal(page.url(), location)

  await click(page, 'Trace fct_orders.credit_card_amount')
  await click(page, 'Full trace')
  await checkGraph(page, 4, 5)
  const paymentLinks = [
    'raw_payments.PAYMENT_METHOD -> stg_payments.payment_method',
    'raw_payments.AMOUNT -> stg_payments.AMOUNT',
    'stg_payments.payment_method -> order_payments.credit_card_amount',
    'stg_payments.AMOUNT -> order_payments.credit_card_amount',
    'order_payments.credit_card_amount -> fct_orders.credit_card_amount',
  ]
  await checkColumnLinks(page, paymentLinks)
  await click(page, 'SQL evidence')
  assert.match(await modal(page).innerText(), /sum\(case when payment_method = 'credit_card' then amount/)
  await page.keyboard.press('Escape')
  await modal(page).waitFor({ state: 'hidden' })
  await click(page, 'Open docs')
  await click(page, 'Back to Lineage')
  await checkGraph(page, 4, 5)
  const node = await card(page, 'stg_payments').boundingBox()
  await drag(page, node.x + 28, node.y + 19, 0, -70)
  await checkColumnLinks(page, paymentLinks)
  await click(page, 'Back to graph')
  await click(page, 'Clear pin')
  await checkGraph(page, 7, 6)
  assert.equal(await coords(page), initial)
  console.log('SQL column links, row endpoints, direct scope, navigation and evidence passed')
}

async function prepareOfflineSample() {
  const page = await open()
  await button(page, 'Open project').waitFor()
  assert.equal(await page.title(), 'dbtv')
  assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), 'dbtv')
  assert.equal(await page.locator('[data-resource]').count(), 0)
  await page.locator('input[type=file]').setInputFiles(['data/manifest.json', 'data/catalog.json'])
  await catalogToLineage(page)
  await checkGraph(page, 7, 6)
  await click(page, 'Project files')
  const pending = page.waitForEvent('download')
  await click(page, 'Save HTML')
  await (await pending).saveAs(saved)
  await page.close()
  // The rest of the suite exercises the real portable export in isolation.
  copyFileSync(saved, file)
  unlinkSync(saved)
  assert.deepEqual(readdirSync(folder), ['index.html'])
  console.log('File picker and offline sample export passed')
}

async function desktop() {
  const page = await open({ colorScheme: 'light' })
  await catalogToLineage(page)
  await checkGraph(page, 7, 6)
  await checkTheme(page, 'light')
  await click(page, 'Use dark mode')
  await checkTheme(page, 'dark')
  await click(page, 'Use light mode')
  await checkTheme(page, 'light')
  console.log('Astryx Neutral, offline fonts and dbt orange in both color modes passed')
  assert.ok(await page.evaluate(() => {
    const mark = document.querySelector('header img')
    return mark?.naturalWidth > 0 && mark.src.startsWith('data:image/svg+xml') &&
      mark.src === document.querySelector('link[rel="icon"]').href
  }), 'inline header icon and favicon must match')
  const first = card(page, 'fct_orders')
  assert.match(await first.innerText(), /bank_transfer_amount/)
  await checkScope(page)
  await traceColumns(page)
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
  const tests = page.locator('[data-resource][data-kind="test"],[data-resource][data-kind="unit_test"]')
  assert.ok(await tests.count() > 0)
  assert.ok(await tests.evaluateAll(items => items.every(el => getComputedStyle(el).borderStyle === 'dashed')))
  await click(page, 'Graph filters')
  await click(page, 'Reset filters')
  await page.keyboard.press('Escape')
  await checkGraph(page, 23, 24)
  await click(page, 'Graph layout')
  await click(page, 'By layer')
  const layer = page.locator('[data-resource="layer-Staging"]')
  await layer.click({ button: 'right' })
  await menuItem(page, 'Explore layer').click()
  await modal(page).getByText('stg_orders', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await layer.click()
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
  await click(page, 'Trace dim_customers v1.email')
  await page.getByText(/No matching column found/).waitFor()
  await click(page, 'Full trace')
  await checkGraph(page, 1, 0)
  await page.getByText(/No SQL column links/).waitFor()
  await click(page, 'Back to graph')
  await click(page, 'Clear pin')
  await checkGraph(page, 2, 1)
  await model.getByText('total_order_amount', { exact: true }).waitFor()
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

async function previewAndSelectors() {
  const page = await open({ colorScheme: 'light' }, url + '#lineage')
  const select = page.getByRole('textbox', { name: '--select', exact: true })
  const exclude = page.getByRole('textbox', { name: '--exclude', exact: true })
  const row = button(page, 'Trace fct_orders.order_id')
  const links = ['raw_orders.ID -> stg_orders.order_id', 'stg_orders.order_id -> fct_orders.order_id']
  await checkGraph(page, 7, 6)
  const initial = await coords(page)
  const before = await row.boundingBox()
  await row.hover()
  await card(page, 'raw_orders').locator('[data-linked]').waitFor()
  await graph(page).locator('[aria-busy=false]').waitFor()
  await checkOpaqueCards(page)
  await checkColumnLinks(page, links)
  const after = await row.boundingBox()
  for (const [axis, dimension] of [['x', 'width'], ['y', 'height']]) {
    assert.ok(Math.abs(before[axis] - after[axis] + (before[dimension] - after[dimension]) / 2) < 1.5,
      'the preview should keep the selected field under the cursor')
  }
  await button(page, 'Trace fct_orders.customer_id').hover()
  await card(page, 'raw_orders').locator('[data-field="USER_ID"][data-linked]').waitFor()
  const credit = button(page, 'Trace fct_orders.credit_card_amount')
  await credit.hover()
  await card(page, 'raw_payments').locator('[data-field="AMOUNT"][data-linked]').waitFor()
  await graph(page).locator('[aria-busy=false]').waitFor()
  assert.ok(await credit.evaluate(el => el.matches(':hover[data-linked]')))
  await page.mouse.move(5, 5)
  await checkGraph(page, 7, 6)
  assert.equal(await coords(page), initial)
  await click(page, 'Zoom out')
  await page.waitForFunction(t => document.querySelector('.vue-flow__viewport').style.transform !== t, initial)
  const previous = await coords(page)
  await select.fill('+fct_orders')
  await exclude.fill('stg_orders')
  await exclude.press('Enter')
  await checkGraph(page, 5, 3)
  assert.ok(await button(page, 'Custom').isChecked())
  assert.match(page.url(), /select=%2Bfct_orders/)
  await click(page, 'Expand columns for fct_orders')
  await row.waitFor()
  await checkGraph(page, 5, 3)
  const custom = await coords(page)
  const excluded = card(page, 'stg_orders')
  await row.hover()
  await excluded.locator('[data-linked]').waitFor()
  await row.click()
  await page.mouse.move(5, 5)
  await graph(page).locator('[aria-busy=false]').waitFor()
  assert.equal(await row.getAttribute('aria-pressed'), 'true')
  assert.equal(await excluded.getAttribute('data-excluded'), 'true')
  assert.match(await excluded.innerText(), /Excluded/i)
  await checkColumnLinks(page, links)
  for (const theme of ['dark', 'light']) {
    await click(page, 'Use ' + theme + ' mode')
    await page.locator('[data-astryx-scheme="' + theme + '"]').first().waitFor({ state: 'attached' })
    await checkOpaqueCards(page)
    assert.ok(await excluded.evaluate(el =>
      Number(getComputedStyle(el.querySelector('header')).opacity) < 1 &&
      Number(getComputedStyle(el.querySelector('[data-linked]')).opacity) === 1))
  }
  await page.keyboard.press('Escape')
  await checkGraph(page, 5, 3)
  assert.equal(await coords(page), custom)
  assert.equal(await exclude.inputValue(), 'stg_orders')
  await select.fill('unknown:orders')
  await click(page, 'Apply')
  await page.getByRole('alert').waitFor()
  assert.equal(await coords(page), custom)
  await select.fill('no_resources_like_this')
  await click(page, 'Apply')
  await page.getByRole('heading', { name: 'No resources match this selection' }).waitFor()
  await click(page, 'Clear selectors')
  await checkGraph(page, 7, 6)
  assert.equal(await coords(page), previous)
  await select.fill('1+fct_orders')
  await click(page, 'Apply')
  await checkGraph(page, 3, 2)
  await page.reload()
  await checkGraph(page, 3, 2)
  assert.equal(await select.inputValue(), '1+fct_orders')
  await page.close()
  console.log('Hover, row switching, pin, exclusion, selector errors, URL and viewport restoration passed')
}

async function graphMenus() {
  const page = await open({}, url + '#lineage')
  const canvas = page.getByLabel('Lineage canvas')
  const menu = page.getByRole('menu')
  const row = button(page, 'Trace fct_orders.order_id')
  const item = name => menuItem(page, name)
  const right = target => target.click({ button: 'right' })
  const corner = { x: 22, y: 45 }
  const checkClear = async () => {
    await checkGraph(page, 7, 6)
    assert.equal(await graph(page).locator('[data-selected="true"], [data-linked], path[marker-end*="amber"]').count(), 0)
    assert.equal(await button(page, 'Clear pin').count(), 0)
    await page.getByText('Select a resource to inspect it.').waitFor()
  }
  await checkGraph(page, 7, 6)
  const initial = await coords(page)
  const bounds = await button(page, 'Trace fct_orders.credit_card_amount').boundingBox()
  await row.click()
  await card(page, 'raw_orders').locator('[data-linked]').waitFor()
  await checkOpaqueCards(page)
  // A column will move under this spot when the original layout comes back.
  const x = bounds.x + 12, y = bounds.y + bounds.height / 2
  assert.ok(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).matches('.vue-flow__pane'), [x, y]))
  await page.mouse.click(x, y)
  await checkClear()
  await page.waitForTimeout(400) // allow a spurious hover preview to fire
  await checkClear()
  assert.equal(await coords(page), initial)
  await page.mouse.move(x + 5, y)
  await card(page, 'raw_payments').locator('[data-linked]').first().waitFor()
  await page.mouse.move(2, 2)
  await checkClear()

  const staging = card(page, 'stg_orders')
  await staging.click()
  await checkOpaqueCards(page)
  await canvas.click({ position: corner })
  await checkClear()
  await right(staging)
  await item('Expand columns').click()
  await button(page, 'Trace stg_orders.order_id').waitFor()
  await right(staging.locator('strong'))
  await item('Collapse columns').click()
  await button(page, 'Expand columns for stg_orders').waitFor()
  await right(row)
  await item('Pin lineage').click()
  await card(page, 'raw_orders').locator('[data-linked]').waitFor()
  const pinned = await coords(page)
  await canvas.click({ button: 'right', position: corner })
  await item('Clear pin and highlights').waitFor()
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  assert.equal(await row.getAttribute('aria-pressed'), 'true')
  assert.equal(await coords(page), pinned)
  await right(row)
  await item('Full trace').click()
  await checkGraph(page, 3, 2)
  await right(row)
  await item('SQL evidence').click()
  await modal(page).locator('pre code').first().waitFor()
  await page.keyboard.press('Escape')
  await canvas.click({ position: corner })
  await checkClear()

  const node = page.locator('.vue-flow__node[data-id$=".stg_orders"]')
  await node.press('Shift+F10')
  await item('Open docs').waitFor()
  await page.keyboard.press('End')
  assert.ok(await item('Exclude from graph').evaluate(el => el === document.activeElement))
  await page.keyboard.press('Enter')
  await checkGraph(page, 6, 5)
  assert.equal(await page.getByRole('textbox', { name: '--exclude' }).inputValue(), 'stg_orders')
  assert.equal(await staging.count(), 0)
  const position = await canvas.evaluate(el => ({ x: el.clientWidth - 10, y: el.clientHeight - 120 }))
  await canvas.click({ button: 'right', position })
  await item('Clear selectors').waitFor()
  assert.ok(await menu.evaluate(el => {
    const b = el.getBoundingClientRect()
    return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight
  }))
  await item('Clear selectors').click()
  await checkGraph(page, 7, 6)
  await right(card(page, 'fct_orders').locator('strong'))
  await item('Show upstream').click()
  await checkGraph(page, 6, 5)
  assert.equal(await page.getByRole('textbox', { name: '--select' }).inputValue(), '+fct_orders')
  await right(staging)
  await item('Show downstream').click()
  await card(page, 'holiday_orders').waitFor()
  assert.equal(await page.getByRole('textbox', { name: '--select' }).inputValue(), 'stg_orders+')
  assert.equal(await card(page, 'raw_orders').count(), 0)
  await right(staging)
  await item('Focus here').click()
  await checkGraph(page, 7, 6)
  await right(staging.locator('strong'))
  await item('Open docs').click()
  await page.getByRole('heading', { name: 'stg_orders' }).waitFor()
  await page.close()
  console.log('Canvas deselection, opacity, resource and column menus, keyboard and selector actions passed')
}

async function inferredChain() {
  const page = await open()
  const names = ['raw', 'enriched', 'cleaned', 'orders']
  const id = name => 'model.chain.' + name
  const nodes = Object.fromEntries(names.map((name, i) => [id(name), {
    name, columns: { id: { data_type: 'integer' } },
    depends_on: { nodes: i ? [id(names[i - 1])] : [] },
    language: i === 3 ? 'sql' : 'python',
    compiled_code: i === 3 ? 'select id from cleaned' : '',
  }]))
  await click(page, 'Project files')
  await page.locator('input[type=file]').setInputFiles(json('manifest.json', { nodes }))
  await page.getByRole('table', { name: 'Catalog resources' }).getByText('orders', { exact: true }).click()
  await click(page, 'Show lineage')
  await checkGraph(page, 2, 1)
  await page.getByRole('textbox', { name: '--select' }).fill('orders')
  await page.getByRole('textbox', { name: '--exclude' }).fill('enriched')
  await click(page, 'Apply')
  await checkGraph(page, 1, 0)
  await click(page, 'Expand columns for orders')
  const row = button(page, 'Trace orders.id')
  await row.hover()
  await card(page, 'raw').locator('[data-linked]').waitFor()
  const links = ['raw.id -> enriched.id', 'enriched.id -> cleaned.id', 'cleaned.id -> orders.id']
  const checkLinks = async () => {
    await graph(page).locator('[aria-busy=false]').waitFor()
    await checkColumnLinks(page, links)
    const dotted = graph(page).locator('path[data-inferred]')
    assert.equal(await dotted.count(), 2)
    assert.ok(await dotted.evaluateAll(paths => paths.every(el => getComputedStyle(el).strokeDasharray !== 'none')))
    assert.equal(await graph(page).locator('.vue-flow__edge').filter({ hasText: 'Inferred' }).count(), 2)
    assert.equal(await card(page, 'enriched').getAttribute('data-excluded'), 'true')
  }
  await checkLinks()
  await row.click()
  await page.mouse.move(5, 5)
  await checkLinks()
  await click(page, 'Full trace')
  await checkGraph(page, 4, 3)
  await checkLinks()
  await click(page, 'SQL evidence')
  await modal(page).getByRole('heading', { name: 'Inferred matches' }).waitFor()
  assert.equal(await modal(page).locator('pre code').count(), 1)
  assert.equal(await modal(page).locator('pre code').innerText(), 'id')
  assert.match(await modal(page).innerText(), /raw\.id → enriched\.id/)
  assert.match(await modal(page).innerText(), /enriched\.id → cleaned\.id/)
  await page.close()
  console.log('Multiple inferred links, mixed SQL evidence and temporary excluded models passed')
}

async function wideColumns() {
  const page = await open()
  const columns = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['value_' + (i + 1), {}]))
  const nodes = {
    'model.check.base': { name: 'base', columns },
    'model.check.wide': { name: 'wide', columns, depends_on: { nodes: ['model.check.base'] },
      compiled_code: 'select * from base' },
  }
  await click(page, 'Project files')
  await page.locator('input[type=file]').setInputFiles(json('manifest.json', { nodes }))
  await page.getByRole('table', { name: 'Catalog resources' }).getByText('wide', { exact: true }).click()
  await click(page, 'Show lineage')
  await click(page, 'View all 30 columns')
  const row = button(page, 'Trace wide.value_29')
  const links = ['base.value_29 -> wide.value_29']
  await row.evaluate(el => el.parentElement.scrollTop = el.parentElement.scrollHeight)
  await row.click()
  await page.mouse.move(5, 5)
  await card(page, 'base').locator('[data-linked]').waitFor()
  await checkColumnLinks(page, links)
  await row.evaluate(el => el.parentElement.scrollTop = 60)
  await page.waitForFunction(() => {
    const path = document.querySelector('path[data-column-link]')
    const { y } = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM())
    const rect = document.querySelector('[data-linked][aria-pressed="true"]').getBoundingClientRect()
    return Math.abs(rect.top + rect.height / 2 - y) < 1.5
  })
  await click(page, 'Full trace')
  await button(page, 'Back to graph').waitFor()
  await checkGraph(page, 2, 1)
  await click(page, 'Back to graph')
  await button(page, 'Show fewer columns').waitFor()
  assert.equal(await row.evaluate(el => el.parentElement.scrollTop), 60)
  await checkColumnLinks(page, links)
  await click(page, 'Trace base.value_29')
  await graph(page).locator('[aria-busy=false]').waitFor()
  await checkColumnLinks(page, links)
  await click(page, 'Clear pin')
  await button(page, 'Show fewer columns').waitFor()
  assert.equal(await row.evaluate(el => el.parentElement.scrollTop), 60)
  await page.close()
  console.log('Wide cards, scrolled row links and pinning from a revealed neighbor passed')
}

async function mobile() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark' })
  await catalogToLineage(page)
  await checkGraph(page, 7, 6)
  await checkTheme(page, 'dark')
  await checkScope(page)
  assert.ok(await card(page, 'count_active_customers').locator('strong').evaluate(el =>
    el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1))
  await button(page, 'Expand columns for stg_orders').tap()
  await button(page, 'Collapse columns for stg_orders').waitFor()
  await checkGraph(page, 7, 6)
  const links = [
    'raw_orders.ID -> stg_orders.order_id',
    'stg_orders.order_id -> fct_orders.order_id',
    'stg_orders.order_id -> holiday_orders.ORDER_ID',
    'stg_orders.order_id -> customer_orders.number_of_orders',
    'customer_orders.number_of_orders -> dim_customers v2.number_of_orders',
    'dim_customers v2.number_of_orders -> dim_customers v1.number_of_orders',
  ]
  await button(page, 'Trace stg_orders.order_id').tap()
  await card(page, 'raw_orders').locator('[data-linked]').waitFor()
  await graph(page).locator('[aria-busy=false]').waitFor()
  await checkColumnLinks(page, links, true)
  await button(page, 'Full trace').tap()
  await checkGraph(page, 7, 6)
  assert.ok(parseInt(await button(page, 'Zoom to 100%').innerText()) >= 80)
  await checkColumnLinks(page, links, true)
  await button(page, 'SQL evidence').tap()
  await modal(page).getByText('id as order_id', { exact: true }).waitFor()
  await button(page, 'Close dialog').tap()
  await button(page, 'Back to graph').tap()
  await button(page, 'Clear pin').waitFor()
  await page.getByLabel('Lineage canvas').tap({ position: { x: 8, y: 45 } })
  await checkGraph(page, 7, 6)
  assert.equal(await graph(page).locator('[data-linked], [data-selected="true"]').count(), 0)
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
  await button(page, 'Browse project tree').tap()
  await page.getByRole('complementary').getByText('stg_orders').tap()
  await page.getByRole('heading', { name: 'stg_orders' }).waitFor()
  await button(page, 'Back to fct_orders').tap()
  await button(page, 'Show lineage').tap()
  for (const width of [320, 414, 720, 980, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    await page.waitForTimeout(180)
    await checkGraph(page, 7, 6)
    await checkScope(page)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.close()
  console.log('Mobile touch, column expansion, tree and resizing passed')
}

async function directLink() {
  const page = await open({}, url + '#docs?id=model.jaffle_shop.fct_orders')
  const tree = page.getByRole('complementary', { name: 'Project tree' })
  const divider = page.getByRole('separator', { name: 'Resize project tree' })
  await divider.waitFor()
  const initial = (await tree.boundingBox()).width
  const grip = await divider.boundingBox()
  await drag(page, grip.x + grip.width / 2, grip.y + grip.height / 2, 65, 0)
  const wider = (await tree.boundingBox()).width
  assert.ok(wider > initial + 50)
  assert.equal(await button(tree, 'fct_orders').getAttribute('aria-current'), 'page')
  await click(tree, 'stg_orders')
  await page.getByRole('heading', { name: 'stg_orders' }).waitFor()
  assert.equal(await button(tree, 'stg_orders').getAttribute('aria-current'), 'page')
  await click(tree, 'Collapse project tree')
  await tree.waitFor({ state: 'hidden' })
  await click(page, 'Expand project tree')
  assert.equal((await tree.boundingBox()).width, wider)
  await page.goBack()
  await page.getByRole('heading', { name: 'fct_orders', exact: true }).waitFor()
  await click(page, 'Code')
  await click(page, 'Back to Catalog')
  await page.getByLabel('Filter catalog').waitFor()
  assert.equal((await tree.boundingBox()).width, wider)
  assert.equal(page.url(), url + '#catalog')
  await page.close()
  console.log('Resizable project tree, detail navigation, back arrow and direct links passed')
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
  for (const kind of ['test', 'unit_test']) {
    nodes[kind + '.scale.' + kind] = { name: kind, resource_type: kind, depends_on: { nodes: [id(999)] } }
  }
  await click(page, 'Project files')
  await page.locator('input[type=file]').setInputFiles(json('manifest.json', { nodes }))
  await catalogToLineage(page)
  await page.locator('[data-resource^="model.scale."]').first().waitFor()
  const start = Date.now()
  await click(page, 'Full DAG')
  await checkGraph(page, 1000, 1260)
  const elapsed = Date.now() - start
  assert.equal(await page.locator('.vue-flow__node').count(), 0)
  await card(page, name(500)).click({ button: 'right' })
  await menuItem(page, 'Zoom to resource').waitFor()
  await page.keyboard.press('Escape')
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
  await click(page, 'Graph filters')
  await page.getByLabel('Show tests').check()
  await page.keyboard.press('Escape')
  await checkGraph(page, 1002, 1262)
  for (const kind of ['test', 'unit_test']) {
    assert.notEqual(await card(page, kind).locator('rect').evaluate(el => getComputedStyle(el).strokeDasharray), 'none')
  }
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
  await catalogToLineage(page)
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
  await catalogToLineage(other)
  await checkGraph(other, 1, 0)
  await click(other, 'Open docs')
  await other.locator('article').getByText('TEXT', { exact: true }).waitFor()
  await click(other, 'Code')
  assert.equal(await other.locator('pre code').textContent(), code)
  await click(other, 'Project files')
  const again = other.waitForEvent('download')
  await click(other, 'Save HTML')
  await (await again).saveAs(saved)
  assert.ok(Math.abs(readFileSync(saved, 'utf8').length - copy.length) < 256,
    'saving an export again must not duplicate the unpacked application')
  await other.close()
  await page.close()
  console.log('Manifest-only import, invalid catalog, project replacement and isolated HTML round trip passed')
}

try {
  await checkHosted(browser, file, saved)
  unlinkSync(saved)
  await prepareOfflineSample()
  await desktop()
  await previewAndSelectors()
  await graphMenus()
  await inferredChain()
  await wideColumns()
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

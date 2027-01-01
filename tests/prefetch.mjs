// Repro + benchmark for viewport vs intent-based prefetch.
// Usage: node tests/prefetch.mjs <port> [label]
import {launchBrowser} from './browser.mjs'

const port = Number(process.argv[2] || 3181)
const label = process.argv[3] || `port-${port}`
const base = `http://127.0.0.1:${port}`
const kib = b => Math.round(b / 102.4) / 10
const median = xs => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const sel = '.universities a[href="/compare"]'

async function track(context, page) {
  const cdp = await context.newCDPSession(page)
  const reqs = new Map()
  const recs = []
  await cdp.send('Network.enable')
  cdp.on('Network.requestWillBeSent', e => {
    reqs.set(e.requestId, {url: e.request.url, type: e.type, headers: e.request.headers, at: Date.now()})
  })
  cdp.on('Network.loadingFinished', e => {
    const r = reqs.get(e.requestId)
    if (r) recs.push({...r, bytes: e.encodedDataLength})
  })
  return {
    recs,
    summary() {
      const firstPrefetch = recs.find(r => r.headers['next-router-prefetch'])?.at
      const split = firstPrefetch ?? Infinity
      const initial = recs.filter(r => r.at < split)
      const extra = recs.filter(r => r.at >= split)
      const sum = (list, types) => list.filter(r => types.includes(r.type)).reduce((a, r) => a + r.bytes, 0)
      return {
        initialJs: sum(initial, ['Script']),
        initialAll: initial.reduce((a, r) => a + r.bytes, 0),
        extraJs: sum(extra, ['Script']),
        extraRsc: sum(extra, ['Fetch', 'XHR']),
        extraCss: sum(extra, ['Stylesheet']),
        extraAll: extra.reduce((a, r) => a + r.bytes, 0),
        extraRequests: extra.length
      }
    }
  }
}

async function settle(page, ms = 1800) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(ms)
}

async function constrained(ctx, saveData = true, effectiveType = '4g') {
  await ctx.addInitScript(([saveData, effectiveType]) => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: {saveData, effectiveType, addEventListener() {}, removeEventListener() {}}
    })
  }, [saveData, effectiveType])
}

async function clickLatency(page, opts = {}) {
  const {hover = false, focus = false, hoverWait = 900, runs = 3} = opts
  const times = []
  for (let i = 0; i < runs; i++) {
    await page.goto(base + '/', {waitUntil: 'networkidle'})
    await settle(page, 1000)
    if (hover) {
      await page.hover(sel)
      await page.waitForTimeout(hoverWait)
    } else if (focus) {
      await page.locator(sel).focus()
      await page.waitForTimeout(hoverWait)
    }
    await page.evaluate(() => {window.__clickAt = performance.now()})
    await page.click(sel)
    await page.waitForURL('**/compare')
    await page.waitForSelector('h1')
    times.push(Math.round(await page.evaluate(() => performance.now() - window.__clickAt)))
  }
  return median(times)
}

const browser = await launchBrowser()
const out = {label, port, consoleErrors: []}
function watch(ctx) {
  ctx.on('page', p => {
    p.on('console', m => {if (m.type() === 'error') out.consoleErrors.push(m.text())})
    p.on('pageerror', e => out.consoleErrors.push(String(e)))
  })
}

// 1. Default (fast) network: viewport prefetch baseline
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  const page = await ctx.newPage()
  const t = await track(ctx, page)
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await settle(page)
  out.fast = t.summary()
  out.fast.saveData = await page.evaluate(() => navigator.connection?.saveData ?? null)
  out.fast.effectiveType = await page.evaluate(() => navigator.connection?.effectiveType ?? null)
  await ctx.close()
}

// 2. Fast click latency with/without hover
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  const page = await ctx.newPage()
  out.clickFastNoHover = await clickLatency(page, {runs: 5})
  out.clickFastHover = await clickLatency(page, {hover: true, runs: 5})
  await ctx.close()
}

// 3. Save-Data: viewport prefetch suppressed, intent still works
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  await constrained(ctx, true, '4g')
  const page = await ctx.newPage()
  const t = await track(ctx, page)
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await settle(page)
  out.saveData = t.summary()
  out.clickSaveDataNoHover = await clickLatency(page, {runs: 5})
  out.clickSaveDataHover = await clickLatency(page, {hover: true, runs: 5})
  // Keyboard focus intent
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await settle(page, 1000)
  const before = t.recs.length
  await page.locator(sel).focus()
  await page.waitForTimeout(1200)
  out.saveData.focusIntentBytes = t.recs.slice(before).reduce((a, r) => a + r.bytes, 0)
  await ctx.close()
}

// 4. Slow effectiveType + throttled network
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  await constrained(ctx, false, '2g')
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 300, downloadThroughput: 50 * 1024, uploadThroughput: 50 * 1024
  })
  const t = await track(ctx, page)
  await page.goto(base + '/', {waitUntil: 'load'})
  await page.waitForTimeout(3500)
  out.slow = t.summary()
  out.slow.effectiveType = await page.evaluate(() => navigator.connection.effectiveType)
  out.clickSlowNoHover = await clickLatency(page, {runs: 2})
  out.clickSlowHover = await clickLatency(page, {hover: true, hoverWait: 2500, runs: 2})
  await ctx.close()
}

// 5. Dropped connection during hover/click, then recovery
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  const page = await ctx.newPage()
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await ctx.setOffline(true)
  await page.hover(sel)
  await page.click(sel)
  await page.waitForTimeout(600)
  out.offline = {url: page.url(), hasBody: await page.locator('body').count() > 0}
  await ctx.setOffline(false)
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await page.click(sel)
  await page.waitForURL('**/compare')
  out.offline.recovered = await page.locator('h1').first().innerText()
  await ctx.close()
}
// Offline on a constrained connection (no prefetched cache)
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  await constrained(ctx, true, '2g')
  const page = await ctx.newPage()
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await ctx.setOffline(true)
  await page.hover(sel)
  await page.click(sel)
  await page.waitForTimeout(600)
  out.offlineConstrained = {url: page.url(), hasBody: await page.locator('body').count() > 0}
  await ctx.setOffline(false)
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await page.click(sel)
  await page.waitForURL('**/compare')
  out.offlineConstrained.recovered = await page.locator('h1').first().innerText()
  await ctx.close()
}

// 6. Normal link behavior: keyboard, modifier click, touch
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}, hasTouch: true})
  watch(ctx)
  await constrained(ctx, true, '2g')
  const page = await ctx.newPage()
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  const link = page.locator(sel)
  out.normal = {href: await link.getAttribute('href'), target: await link.getAttribute('target')}
  const [popup] = await Promise.all([ctx.waitForEvent('page'), link.click({modifiers: ['Control']})])
  await popup.waitForLoadState('domcontentloaded')
  out.normal.modifierOpensNewTab = popup.url().includes('/compare')
  await popup.close()
  await page.keyboard.press('Tab')
  out.normal.tabFocusIsLink = await page.evaluate(() => document.activeElement?.tagName === 'A')
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await page.locator(sel).tap()
  await page.waitForURL('**/compare')
  out.normal.touchNavigates = page.url().endsWith('/compare')
  await ctx.close()
}

await browser.close()
for (const [k, v] of Object.entries(out)) {
  if (v && typeof v === 'object' && 'initialAll' in v) {
    console.log(k, JSON.stringify({
      initialJsKiB: kib(v.initialJs), initialAllKiB: kib(v.initialAll),
      extraJsKiB: kib(v.extraJs), extraRscKiB: kib(v.extraRsc),
      extraCssKiB: kib(v.extraCss), extraAllKiB: kib(v.extraAll),
      extraRequests: v.extraRequests,
      focusIntentBytes: v.focusIntentBytes, saveData: v.saveData, effectiveType: v.effectiveType
    }))
  } else console.log(k, JSON.stringify(v))
}

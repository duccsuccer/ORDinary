// Repro + benchmark assertions for Save-Data intent-based prefetch.
// Usage: node tests/prefetch.mjs <port> [label]
import assert from 'node:assert/strict'
import {launchBrowser} from './browser.mjs'

const port = Number(process.argv[2] || 3184)
const label = process.argv[3] || `port-${port}`
const base = `http://127.0.0.1:${port}`
const sel = '.universities a[href="/compare"]'
const kib = b => Math.round(b / 102.4) / 10
const median = xs => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]

async function track(page, cdp) {
  cdp ??= await page.context().newCDPSession(page)
  const reqs = new Map()
  const recs = []
  const prefetchStarts = []
  await cdp.send('Network.enable')
  cdp.on('Network.requestWillBeSent', e => {
    const at = e.timestamp
    if (Object.keys(e.request.headers).some(key => key.toLowerCase() === 'next-router-prefetch')) {
      prefetchStarts.push(at)
    }
    reqs.set(e.requestId, {url: e.request.url, type: e.type, at})
  })
  cdp.on('Network.loadingFinished', e => {
    const r = reqs.get(e.requestId)
    if (r) recs.push({...r, bytes: e.encodedDataLength})
  })
  return {
    recs,
    bytesSince(n) {
      return recs.slice(n).reduce((a, r) => a + r.bytes, 0)
    },
    summary() {
      const split = prefetchStarts[0] ?? Infinity
      const initial = recs.filter(r => r.at < split)
      const extra = recs.filter(r => r.at >= split)
      const sum = (list, types) => list.filter(r => types.includes(r.type)).reduce((a, r) => a + r.bytes, 0)
      return {
        prefetchStarts: prefetchStarts.length,
        initialJs: sum(initial, ['Script']),
        extraJs: sum(extra, ['Script']),
        extraRsc: sum(extra, ['Fetch', 'XHR']),
        extraCss: sum(extra, ['Stylesheet']),
        extraAll: extra.reduce((a, r) => a + r.bytes, 0),
        extraRequests: extra.length
      }
    }
  }
}

async function config(ctx, {saveData = false, effectiveType = '4g'}) {
  await ctx.addInitScript(([saveData, effectiveType]) => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: {saveData, effectiveType, addEventListener() {}, removeEventListener() {}}
    })
  }, [saveData, effectiveType])
}

async function throttle(page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 300, downloadThroughput: 50 * 1024, uploadThroughput: 50 * 1024
  })
  return cdp
}

// Every sample uses a brand-new browser context: no HTTP or router cache reuse.
async function coldClick(opts, runs = 3) {
  const {hover = false, focus = false, offline = false, ...net} = opts
  const samples = []
  for (let i = 0; i < runs; i++) {
    const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
    await config(ctx, net)
    const page = await ctx.newPage()
    const cdp = net.throttled ? await throttle(page) : undefined
    const t = await track(page, cdp)
    await page.goto(base + '/', {waitUntil: net.throttled ? 'load' : 'networkidle'})
    await page.waitForTimeout(net.throttled ? 2000 : 1400)
    const before = t.recs.length
    if (hover) {
      await page.hover(sel)
      await page.waitForTimeout(net.throttled ? 5000 : 1000)
    } else if (focus) {
      await page.locator(sel).focus()
      await page.waitForTimeout(1000)
    }
    const hoverBytes = t.bytesSince(before)
    if (offline) {
      // Use the same CDP session as throttling; Playwright setOffline can be overridden by it.
      const c = cdp ?? await ctx.newCDPSession(page)
      await c.send('Network.emulateNetworkConditions', {
        offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
      })
    }
    await page.evaluate(() => {window.__clickAt = performance.now()})
    await page.click(sel)
    try {
      await page.waitForURL('**/compare', {timeout: 8000})
      await page.waitForSelector('h1', {timeout: 8000})
      samples.push({ms: Math.round(await page.evaluate(() => performance.now() - window.__clickAt)), hoverBytes, landed: true})
    } catch {
      samples.push({ms: null, hoverBytes, landed: false})
    }
    await ctx.close()
  }
  return {
    landed: samples.filter(s => s.landed).length,
    ms: median(samples.filter(s => s.ms !== null).map(s => s.ms)) ?? null,
    hoverBytes: median(samples.map(s => s.hoverBytes))
  }
}

const browser = await launchBrowser()
const out = {label, port, consoleErrors: []}
function watch(ctx) {
  ctx.on('page', p => {
    p.on('console', m => {if (m.type() === 'error') out.consoleErrors.push(m.text())})
    p.on('pageerror', e => out.consoleErrors.push(String(e)))
  })
}

async function loadBytes(net, caseName) {
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  await config(ctx, net)
  const page = await ctx.newPage()
  const cdp = net.throttled ? await throttle(page) : undefined
  const t = await track(page, cdp)
  await page.goto(base + '/', {waitUntil: net.throttled ? 'load' : 'networkidle'})
  await page.waitForTimeout(net.throttled ? 2500 : 1800)
  out[caseName] = t.summary()
  await ctx.close()
}

await loadBytes({saveData: false, effectiveType: '4g'}, 'fast')
await loadBytes({saveData: false, effectiveType: '2g', throttled: true}, 'slowNoSaveData')
await loadBytes({saveData: true, effectiveType: '2g', throttled: true}, 'slowSaveData')

out.fastClickNoHover = await coldClick({saveData: false, effectiveType: '4g'})
out.fastClickHover = await coldClick({saveData: false, effectiveType: '4g', hover: true})
out.slowNoSaveDataClickNoHover = await coldClick({saveData: false, effectiveType: '2g', throttled: true})
out.slowNoSaveDataClickHover = await coldClick({saveData: false, effectiveType: '2g', throttled: true, hover: true})
out.slowSaveDataClickNoHover = await coldClick({saveData: true, effectiveType: '2g', throttled: true})
out.slowSaveDataClickHover = await coldClick({saveData: true, effectiveType: '2g', throttled: true, hover: true})
out.slowSaveDataFocus = await coldClick({saveData: true, effectiveType: '2g', throttled: true, focus: true})
out.offlineNoSaveData = await coldClick({saveData: false, effectiveType: '2g', throttled: true, offline: true}, 1)
out.offlineSaveDataNoHover = await coldClick({saveData: true, effectiveType: '2g', throttled: true, offline: true}, 1)
out.offlineSaveDataHover = await coldClick({saveData: true, effectiveType: '2g', throttled: true, hover: true, offline: true}, 1)

// Normal link behavior (keyboard, modifier click, touch) under Save-Data
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}, hasTouch: true})
  watch(ctx)
  await config(ctx, {saveData: true, effectiveType: '2g'})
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
  if (v && typeof v === 'object' && 'initialJs' in v) {
    console.log(k, JSON.stringify({
      initialJsKiB: kib(v.initialJs), extraJsKiB: kib(v.extraJs),
      extraRscKiB: kib(v.extraRsc), extraCssKiB: kib(v.extraCss),
      extraAllKiB: kib(v.extraAll), extraRequests: v.extraRequests, prefetchStarts: v.prefetchStarts
    }))
  } else console.log(k, JSON.stringify(v))
}

// Assertions: default fast behavior preserved, Save-Data intent works, offline tradeoff honest
assert(out.fast.extraJs > 100 * 1024, 'fast network must keep viewport prefetch')
assert(out.slowNoSaveData.extraAll > 50 * 1024, '2g without saveData must keep viewport prefetch')
assert.equal(out.slowSaveData.prefetchStarts, 0, 'saveData must suppress even unfinished viewport prefetches')
assert(out.slowSaveDataClickHover.hoverBytes > 0, 'hover must trigger intent prefetch under saveData')
assert(out.slowSaveDataFocus.hoverBytes > 0, 'focus must trigger intent prefetch under saveData')
assert(out.slowSaveDataClickHover.ms < out.slowSaveDataClickNoHover.ms, 'hover must speed up cold saveData click')
assert.equal(out.offlineNoSaveData.landed, 1, '2g without saveData navigates offline from prefetch')
assert.equal(out.offlineSaveDataNoHover.landed, 0, 'saveData without intent cannot navigate offline')
assert.equal(out.offlineSaveDataHover.landed, 1, 'saveData with hover intent navigates offline')
assert.equal(out.normal.modifierOpensNewTab, true)
assert.equal(out.normal.tabFocusIsLink, true)
assert.equal(out.normal.touchNavigates, true)
assert.equal(out.normal.href, '/compare')
assert.equal(out.normal.target, null)

console.log('ALL ASSERTIONS PASSED')

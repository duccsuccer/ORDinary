// Repro + benchmark assertions for reversible, opt-in Save-Data prefetch.
// Usage: node tests/prefetch.mjs <port> [label]
// Compare origin/main on 3181 with this branch on 3184.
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
    prefetchStarts,
    bytesSince(n) {return recs.slice(n).reduce((a, r) => a + r.bytes, 0)},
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

async function config(ctx, {saveData = false, effectiveType = '4g', optIn}) {
  await ctx.addInitScript(([saveData, effectiveType, optIn]) => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: {saveData, effectiveType, addEventListener() {}, removeEventListener() {}}
    })
    try {
      if (optIn === true) localStorage.setItem('ord-data-saver', '1')
      if (optIn === false) localStorage.removeItem('ord-data-saver')
    } catch {}
  }, [saveData, effectiveType, optIn])
}

async function throttle(page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 300, downloadThroughput: 50 * 1024, uploadThroughput: 50 * 1024
  })
  return cdp
}

async function setOffline(cdp, offline) {
  await cdp.send('Network.emulateNetworkConditions', offline
    ? {offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0}
    : {offline: false, latency: 300, downloadThroughput: 50 * 1024, uploadThroughput: 50 * 1024})
}

// Every sample uses a brand-new browser context: no HTTP or router cache reuse.
async function coldClick(opts, runs = 3) {
  const {from = '/', href = sel, hover = false, focus = false, touch = false, keyboard = false,
    offline = false, settleMs, ...net} = opts
  const wait = settleMs ?? (net.throttled ? (offline ? 6000 : 2000) : 1400)
  const samples = []
  for (let i = 0; i < runs; i++) {
    const ctx = await browser.newContext({viewport: {width: 1280, height: 800}, hasTouch: touch})
    await config(ctx, net)
    const page = await ctx.newPage()
    const cdp = net.throttled || offline ? await throttle(page) : undefined
    const t = await track(page, cdp)
    await page.goto(base + from, {waitUntil: net.throttled ? 'load' : 'networkidle'})
    await page.waitForTimeout(wait)
    const before = t.recs.length
    if (hover) {
      await page.hover(href)
      await page.waitForTimeout(net.throttled ? 5000 : 1000)
    } else if (focus || keyboard) {
      await page.locator(href).focus()
      if (!keyboard) await page.waitForTimeout(net.throttled ? 4000 : 1000)
    }
    const intentBytes = t.bytesSince(before)
    if (offline) await setOffline(cdp, true)
    await page.evaluate(() => {window.__clickAt = performance.now()})
    const targetHref = await page.locator(href).getAttribute('href')
    const dest = new URL(targetHref, base + from).pathname
    if (touch) await page.locator(href).tap()
    else if (keyboard) await page.keyboard.press('Enter')
    else await page.click(href)
    try {
      await page.waitForURL(u => u.pathname === dest, {timeout: 8000})
      await page.waitForSelector('h1', {timeout: 8000})
      samples.push({ms: Math.round(await page.evaluate(() => performance.now() - window.__clickAt)), intentBytes, landed: true})
    } catch {
      samples.push({ms: null, intentBytes, landed: false})
    }
    let recovered = null
    if (offline) {
      await setOffline(cdp, false)
      await page.goto(base + from, {waitUntil: 'load'})
      await page.waitForTimeout(1000)
      await page.click(href)
      try {
        await page.waitForURL(u => u.pathname === dest, {timeout: 8000})
        recovered = (await page.locator('h1').count()) > 0
      } catch {recovered = false}
    }
    samples[samples.length - 1].recovered = recovered
    await ctx.close()
  }
  return {
    landed: samples.filter(s => s.landed).length,
    recovered: samples.filter(s => s.recovered === true).length,
    ms: median(samples.filter(s => s.ms !== null).map(s => s.ms)) ?? null,
    intentBytes: median(samples.map(s => s.intentBytes))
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
  out[caseName] = {...t.summary(), control: await page.locator('.dataSaver input[type="checkbox"]').count()}
  await ctx.close()
}

await loadBytes({saveData: false, effectiveType: '4g'}, 'fast')
await loadBytes({saveData: false, effectiveType: '2g', throttled: true}, 'slowNoSaveData')
await loadBytes({saveData: true, effectiveType: '2g', throttled: true}, 'slowSaveDataDefault')
await loadBytes({saveData: true, effectiveType: '2g', throttled: true, optIn: true}, 'slowSaveDataOptIn')

const hasControl = out.slowSaveDataDefault.control === 1
out.hasControl = hasControl

const slowNoSave = {saveData: false, effectiveType: '2g', throttled: true}
const slowSaveDefault = {saveData: true, effectiveType: '2g', throttled: true}
const slowSaveOptIn = {saveData: true, effectiveType: '2g', throttled: true, optIn: true}

out.fastClickNoHover = await coldClick({saveData: false, effectiveType: '4g'})
out.fastClickHover = await coldClick({saveData: false, effectiveType: '4g', hover: true})
out.slowNoSaveDataClick = await coldClick(slowNoSave)
out.slowSaveDataClickDefault = await coldClick(slowSaveDefault)
out.slowSaveDataTouchDefault = await coldClick({...slowSaveDefault, touch: true})
out.slowSaveDataKeyboardDefault = await coldClick({...slowSaveDefault, keyboard: true})
out.slowSaveDataClickOptInNoHover = await coldClick(slowSaveOptIn)
out.slowSaveDataTouchOptIn = await coldClick({...slowSaveOptIn, touch: true})
out.slowSaveDataClickOptInHover = await coldClick({...slowSaveOptIn, hover: true})
out.slowSaveDataFocusOptIn = await coldClick({...slowSaveOptIn, focus: true})
out.slowSaveDataKeyboardOptIn = await coldClick({...slowSaveOptIn, keyboard: true})

// Offline after prefetch has settled, plus dropped-connection recovery
out.offlineSlowNoSaveData = await coldClick({...slowNoSave, offline: true}, 1)
out.offlineSaveDataDefault = await coldClick({...slowSaveDefault, offline: true}, 1)
out.offlineSaveDataOptInNoHover = await coldClick({...slowSaveOptIn, offline: true}, 1)
out.offlineSaveDataOptInHover = await coldClick({...slowSaveOptIn, hover: true, offline: true}, 1)

// Multiple routes, direct cold touch/mouse without hover
out.routes = {}
for (const [name, from, href] of [
  ['compare', '/', sel],
  ['sources', '/', 'footer a[href="/sources"]'],
  ['plan', '/', '.navPlan'],
  ['compareToSources', '/compare', 'footer a[href="/sources"]']
]) {
  out.routes[name] = {
    default: await coldClick({...slowSaveDefault, from, href}, 1),
    optIn: await coldClick({...slowSaveOptIn, from, href}, 1)
  }
}

// Reversible control: opt in and back out on the same live page
if (hasControl) {
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}})
  watch(ctx)
  await config(ctx, slowSaveDefault)
  const page = await ctx.newPage()
  const cdp = await throttle(page)
  const t = await track(page, cdp)
  await page.goto(base + '/', {waitUntil: 'load'})
  await page.waitForTimeout(2000)
  const box = page.locator('.dataSaver input[type="checkbox"]')
  await box.check()
  const onStarts = t.prefetchStarts.length
  await page.reload({waitUntil: 'load'})
  await page.waitForTimeout(2500)
  out.toggle = {
    prefetchStartsDuringOptIn: t.prefetchStarts.length - onStarts
  }
  await box.uncheck()
  const offStarts = t.prefetchStarts.length
  await page.reload({waitUntil: 'load'})
  await page.waitForTimeout(2500)
  out.toggle.prefetchStartsAfterOptOut = t.prefetchStarts.length - offStarts
  out.toggle.storage = await page.evaluate(() => localStorage.getItem('ord-data-saver'))
  await ctx.close()
}

// Normal link behavior (keyboard, modifier click, touch) under Save-Data
{
  const ctx = await browser.newContext({viewport: {width: 1280, height: 800}, hasTouch: true})
  watch(ctx)
  await config(ctx, slowSaveDefault)
  const page = await ctx.newPage()
  await page.goto(base + '/', {waitUntil: 'networkidle'})
  await page.waitForTimeout(1200)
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
      extraAllKiB: kib(v.extraAll), prefetchStarts: v.prefetchStarts, control: v.control
    }))
  } else console.log(k, JSON.stringify(v))
}

// Default-parity assertions (must hold on both origin/main and this branch)
assert(out.fast.extraJs > 100 * 1024, 'fast network must keep viewport prefetch')
assert(out.slowNoSaveData.extraAll > 50 * 1024, '2g without saveData must keep viewport prefetch')
assert.equal(out.slowSaveDataDefault.prefetchStarts, out.slowNoSaveData.prefetchStarts,
  'Save-Data default must not change viewport prefetch')
assert(out.slowSaveDataClickDefault.landed === 3 && out.slowSaveDataClickDefault.ms < 400,
  'default Save-Data direct click must stay fast')
assert(out.slowSaveDataTouchDefault.landed === 3 && out.slowSaveDataTouchDefault.ms < 400,
  'default Save-Data direct touch must stay fast')
assert.equal(out.slowSaveDataKeyboardDefault.landed, 3, 'default Save-Data keyboard navigation works')
assert.equal(out.offlineSaveDataDefault.landed, 1, 'default Save-Data navigates offline after settling')
assert.equal(out.offlineSlowNoSaveData.landed, 1, '2g without Save-Data navigates offline after settling')
assert.equal(out.offlineSaveDataDefault.recovered, 1, 'default Save-Data recovers after dropped connection')
assert.equal(out.offlineSlowNoSaveData.recovered, 1, '2g recovers after dropped connection')
assert.equal(out.normal.modifierOpensNewTab, true)
assert.equal(out.normal.tabFocusIsLink, true)
assert.equal(out.normal.touchNavigates, true)
assert.equal(out.normal.href, '/compare')
assert.equal(out.normal.target, null)

if (hasControl) {
  assert.equal(out.slowSaveDataOptIn.prefetchStarts, 0, 'opt-in must suppress viewport prefetch requests')
  assert.equal(out.slowSaveDataOptIn.extraAll, 0, 'opt-in must suppress viewport prefetch bytes')
  assert(out.slowSaveDataClickOptInHover.intentBytes > 0, 'hover must restore intent prefetch')
  assert(out.slowSaveDataFocusOptIn.intentBytes > 0, 'focus must restore intent prefetch')
  assert(out.slowSaveDataClickOptInHover.ms < out.slowSaveDataClickOptInNoHover.ms, 'hover speeds up opted-in click')
  assert.equal(out.offlineSaveDataOptInNoHover.landed, 0, 'opt-in without intent loses offline navigation')
  assert.equal(out.offlineSaveDataOptInHover.landed, 1, 'opt-in with hover intent keeps offline navigation')
  assert.equal(out.offlineSaveDataOptInNoHover.recovered, 1, 'opt-in recovers after dropped connection')
  assert.equal(out.offlineSaveDataOptInHover.recovered, 1, 'opt-in with intent recovers after dropped connection')
  assert.equal(out.toggle.prefetchStartsDuringOptIn, 0, 'opt-in suppresses prefetch on reload')
  assert(out.toggle.prefetchStartsAfterOptOut > 0, 'opting out restores prefetch on reload')
  assert.equal(out.toggle.storage, '0', 'opt-in is reversible')
  for (const r of Object.values(out.routes)) {
    assert.equal(r.default.landed, 1)
    assert.equal(r.optIn.landed, 1)
  }
}

console.log(hasControl ? 'ALL ASSERTIONS PASSED (opt-in build)' : 'ALL DEFAULT-PARITY ASSERTIONS PASSED')

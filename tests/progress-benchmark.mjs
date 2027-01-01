// Production benchmark for notes edits in the Progress tab.
// Usage: node tests/progress-benchmark.mjs --url=http://127.0.0.1:3182 --label=after
import { chromium } from '@playwright/test'

const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=')
  return [key, rest.join('=') || 'true']
}))
const baseUrl = args.url || `http://127.0.0.1:${args.port || 3182}`
const label = args.label || baseUrl
const edits = Number(args.edits || 12)
const histories = args.histories ? args.histories.split(',').map(Number) : [0, 200]
const conditions = args.conditions
  ? args.conditions.split(',')
  : ['normal', 'cpu4', 'slow', 'offline', 'cpu4-slow', 'cpu4-offline']

const NETWORKS = {
  normal: null,
  slow: { offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 },
  offline: { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 },
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}
const r2 = (value) => Math.round(value * 100) / 100

const browser = await chromium.launch({ channel: 'chrome' })
const rows = []
try {
  for (const condition of conditions) {
    const cpu = Number((condition.match(/cpu(\d+)/) || [])[1] || 1)
    const networkName = condition.includes('slow') ? 'slow' : condition.includes('offline') ? 'offline' : 'normal'
    for (const historyCount of histories) {
      const context = await browser.newContext()
      const page = await context.newPage()
      page.setDefaultTimeout(30000)
      await page.addInitScript(() => {
        window.__tsTimes = []
        const original = Date.prototype.toLocaleString
        window.__nativeToLocaleString = original
        Date.prototype.toLocaleString = function (...args) {
          const start = performance.now()
          const result = original.apply(this, args)
          window.__tsTimes.push(performance.now() - start)
          return result
        }
      })
      try {
        await page.goto(`${baseUrl}/plan`)
        await page.waitForFunction(() => localStorage.getItem('ordinary.plan.v1'))
        await page.evaluate((n) => {
          const key = 'ordinary.plan.v1'
          const plan = JSON.parse(localStorage.getItem(key))
          plan.onboarded = true
          for (const id of plan.answers.schools) {
            plan.progress.unis[id] = {
              ...(plan.progress.unis[id] || {}),
              status: 'Interested',
              notes: '',
              history: Array.from({ length: n }, (_, i) => ({
                status: i % 2 ? 'Preparing' : 'Submitted',
                at: new Date(1.8e12 + i * 60000).toISOString(),
              })),
              custom: [],
              updatedAt: null,
            }
          }
          localStorage.setItem(key, JSON.stringify(plan))
        }, historyCount)
        await page.reload()
        await page.getByRole('button', { name: 'Progress', exact: true }).click()
        const notes = page.locator('#progress-notes')
        await notes.waitFor()
        const cdp = await context.newCDPSession(page)
        if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
        const network = NETWORKS[networkName]
        if (network) {
          await cdp.send('Network.enable')
          await cdp.send('Network.emulateNetworkConditions', network)
        }
        // Warm up React, persistence effects and textarea editing once.
        await page.evaluate(() => {
          const el = document.querySelector('#progress-notes')
          const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
          setter.call(el, 'warmup')
          el.dispatchEvent(new Event('input', { bubbles: true }))
        })
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))

        const render = []
        const total = []
        const calls = []
        const localeMs = []
        for (let i = 0; i < edits; i++) {
          const sample = await page.evaluate(async ({ i }) => {
            const el = document.querySelector('#progress-notes')
            const value = 'hello' + i
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
            window.__tsTimes.length = 0
            const start = performance.now()
            setter.call(el, value)
            el.dispatchEvent(new Event('input', { bubbles: true }))
            const renderMs = performance.now() - start
            await new Promise((resolve) => requestAnimationFrame(resolve))
            const totalMs = performance.now() - start
            const times = Array.from(document.querySelectorAll('time[datetime]'))
            const expected = times.map((time) => window.__nativeToLocaleString.call(
              new Date(time.getAttribute('datetime')),
              'en-SG',
              { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' },
            ))
            return {
              renderMs,
              totalMs,
              calls: window.__tsTimes.length,
              localeMs: window.__tsTimes.reduce((a, b) => a + b, 0),
              valueOk: el.value === value,
              timeCount: times.length,
              timeMatches: times.every((time, index) => time.textContent === expected[index]),
            }
          }, { i })
          if (!sample.valueOk) throw new Error(`${label} ${condition} ${historyCount}: textarea did not update`)
          await page.waitForFunction((value) => {
            const plan = JSON.parse(localStorage.getItem('ordinary.plan.v1'))
            return plan.progress.unis[plan.answers.schools[0]]?.notes === value
          }, 'hello' + i)
          if (sample.timeCount !== historyCount) throw new Error(`${label} ${condition} ${historyCount}: rendered ${sample.timeCount} timestamps`)
          if (!sample.timeMatches) throw new Error(`${label} ${condition} ${historyCount}: timestamp text changed`)
          render.push(sample.renderMs)
          total.push(sample.totalMs)
          calls.push(sample.calls)
          localeMs.push(sample.localeMs)
        }
        rows.push({
          label,
          condition,
          history: historyCount,
          edits,
          callsPerEdit: median(calls),
          localeMsPerEdit: r2(median(localeMs)),
          renderMs: r2(median(render)),
          totalMs: r2(median(total)),
          maxTotalMs: r2(Math.max(...total)),
        })
      } finally {
        await context.close()
      }
    }
  }
} finally {
  await browser.close()
}

console.log(JSON.stringify(rows, null, 2))
console.log('\nlabel | condition | history | calls/edit | locale ms | render ms | total ms | max total ms')
for (const row of rows) {
  console.log([row.label, row.condition, row.history, row.callsPerEdit, row.localeMsPerEdit, row.renderMs, row.totalMs, row.maxTotalMs].join(' | '))
}

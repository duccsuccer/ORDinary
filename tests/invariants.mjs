import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'

const base = process.env.BASE_URL || 'http://localhost:3131'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const failures = []
async function scenario(name, test, setup) {
  const page = await browser.newPage({ timezoneId: 'America/Los_Angeles' })
  page.setDefaultTimeout(5000)
  page.on('pageerror', error => failures.push(error.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('ordinary.plan.v1')))
  try {
    await page.clock.setFixedTime(new Date('2027-02-03T23:59:59+08:00'))
    if (setup) await page.addInitScript(setup)
    await page.goto(base + '/plan', { waitUntil: 'networkidle' })
    await test(page, button, saved)
    console.log('pass', name)
  } catch (error) {
    failures.push(name + ' ' + error.message.slice(0, 220))
  } finally { await page.close() }
}
try {
  await scenario('empty draft survives reload', async (page, button) => {
    await button('Continue').click()
    await button('Clear').click()
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal(await button('See my plan').isDisabled(), true)
  })
  await scenario('hidden dates cannot block completion', async (page, button) => {
    await page.locator('#enlistment').fill('2027-01-01')
    await page.getByRole('checkbox').uncheck()
    await page.locator('#ord').fill('2026-12-31')
    assert.equal(await button('Continue').isEnabled(), true)
  })
  await scenario('Singapore midnight refresh', async (page, button) => {
    await page.getByRole('radio', { name: 'Completed NS' }).check()
    await button('Continue').click()
    await button('See my plan').click()
    const card = page.locator('#uni-nus')
    await expect(card).toContainText('Closes today')
    await page.clock.setFixedTime(new Date('2027-02-04T00:00:01+08:00'))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(card).toContainText('Closed 1 day ago', { timeout: 1500 })
  })
  await scenario('missing ORD and conditional opening preserve published evidence', async (page, button) => {
    await page.locator('#qualification').selectOption('A-Level')
    await button('Continue').click()
    await button('See my plan').click()
    await expect(page.locator('#uni-nus')).toContainText('ORD date not provided', { timeout: 1500 })
    await expect(page.locator('#uni-ntu')).toContainText('Opens on results release')
  })
  await scenario('reserved status is respected in actions', async (page, button) => {
    await page.getByRole('radio', { name: 'Completed NS' }).check()
    await button('Continue').click()
    await button('See my plan').click()
    await button('Progress').click()
    await page.locator('#progress-status').selectOption('Reserved')
    const next = page.getByText('Next closing', { exact: true }).locator('..')
    await expect(next).toContainText('NTU', { timeout: 1500 })
    await button('Overview').click()
    const card = page.locator('#uni-nus')
    await expect(card).toContainText('Reserved')
    assert.doesNotMatch(await card.innerText(), /Submit your National University/)
  })
  await scenario('restored unchecked returning tasks can be completed and reopened', async (page, button, saved) => {
    const plan = await saved()
    plan.onboarded = true
    for (const id of plan.answers.schools) plan.progress.unis[id] = { status: 'Reserved' }
    const key = 'return:returning:NUS:confirm'
    plan.progress.checklist[key] = { done: false, doneAt: null }
    await page.evaluate(data => localStorage.setItem('ordinary.plan.v1', JSON.stringify(data)), plan)
    await page.reload({ waitUntil: 'networkidle' })
    const returning = page.locator('[aria-labelledby="returning-title"]')
    await expect(returning.locator('article')).toHaveCount(6)
    for (const article of await returning.locator('article').all()) {
      await expect(article.getByRole('link').first()).toHaveAttribute('href', /^https:\/\//)
    }
    const task = returning.locator('[id="returning:NUS:confirm"]')
    await task.check()
    await page.reload({ waitUntil: 'networkidle' })
    await expect(task).toBeChecked()
    await task.uncheck()
    await page.reload({ waitUntil: 'networkidle' })
    await expect(task).not.toBeChecked()
  })
  await scenario('adding tasks preserves existing task identities', async (page, button, saved) => {
    const plan = await saved()
    plan.onboarded = true
    plan.progress.unis.NUS = { custom: [{ id: 'c-1', label: 'Existing task', done: true }] }
    await page.evaluate(data => localStorage.setItem('ordinary.plan.v1', JSON.stringify(data)), plan)
    await page.reload({ waitUntil: 'networkidle' })
    await button('Progress').click()
    for (const label of ['First addition', 'Second addition']) {
      await page.locator('#custom-task-label').fill(label)
      await button('Add task').click()
      await expect(page.getByText(label, { exact: true })).toBeVisible()
    }
    await page.reload({ waitUntil: 'networkidle' })
    const tasks = (await saved()).progress.unis.NUS.custom
    assert.equal(tasks.length, 3)
    assert.equal(new Set(tasks.map(t => t.id)).size, 3)
    assert.deepEqual(tasks.map(t => t.done), [true, false, false])
  })
  await scenario('unrecoverable storage is never overwritten by autosave', async (page, button) => {
    await button('Continue').click()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/Step 2 of 2/)).toBeVisible()
    assert.equal(await page.evaluate(() => localStorage.getItem('ordinary.plan.v1')), '{bad')
  }, () => {
    localStorage.setItem('ordinary.plan.v1', '{bad')
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function(key, value) {
      if (key.endsWith('.recovery')) throw new Error('Storage full')
      original.call(this, key, value)
    }
  })
  await scenario('a later write from another tab survives a stale edit', async (page, button, saved) => {
    const updated = await saved()
    updated.answers.fields = 'Edit in tab two'
    await page.evaluate(data => localStorage.setItem('ordinary.plan.v1', JSON.stringify(data)), updated)
    await button('Continue').click()
    await expect(page.getByText(/Another tab changed the plan/)).toBeVisible()
    assert.deepEqual(await saved(), updated)
  })
  await scenario('retired school IDs never select unrelated universities', async (page, button, saved) => {
    const updated = await saved()
    updated.answers.schools = ['retired']
    updated.onboarded = true
    await page.evaluate(data => localStorage.setItem('ordinary.plan.v1', JSON.stringify(data)), updated)
    await page.reload({ waitUntil: 'networkidle' })
    assert.deepEqual((await saved()).answers.schools, [])
    await expect(button('See my plan')).toBeDisabled()
  })
  await scenario('saved dates outside the form domain preserve progress and require review', async (page, button, saved) => {
    const plan = await saved()
    Object.assign(plan.answers, { ord: '9999-12-31', ordUnknown: false })
    plan.progress.unis.NUS = { notes: 'Keep this note' }
    plan.onboarded = true
    await page.evaluate(data => localStorage.setItem('ordinary.plan.v1', JSON.stringify(data)), plan)
    await page.reload({ waitUntil: 'networkidle' })
    await expect(page.getByText(/Review your service dates/)).toBeVisible()
    await expect(button('Continue')).toBeDisabled()
    assert.equal((await saved()).progress.unis.NUS.notes, 'Keep this note')
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ordinary.plan.v1.recovery'))), plan)
  })
  await scenario('milestones advance on repeated clicks', async (page, button) => {
    await button('Continue').click()
    await button('See my plan').click()
    const selected = page.locator('[role=gridcell][aria-selected=true]')
    await button('Next milestone').click()
    const first = await selected.getAttribute('data-date')
    await button('Next milestone').click()
    assert.notEqual(await selected.getAttribute('data-date'), first)
  })
  await scenario('only explicit shortlists change selections', async (page, button, saved) => {
    await button('Continue').click()
    await button('See my plan').click()
    const before = await saved()
    await page.evaluate(() => { location.hash = 'share=' + btoa('{"v":1,"ids":["NUS"]}').replace(/=+$/, '') })
    await expect(button('Clone these schools')).toBeVisible()
    await page.evaluate(() => { location.hash = 'timeline' })
    await expect(button('Clone these schools')).toHaveCount(0, { timeout: 1500 })
    assert.deepEqual(await saved(), before)
  })
} finally { await browser.close() }
assert.deepEqual(failures, [])

import {expect} from '@playwright/test'
import {launchBrowser} from './browser.mjs'
import AxeBuilder from '@axe-core/playwright'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.env.BASE_URL||'http://localhost:3131'
await mkdir('test-results',{recursive:true})
const browser=await launchBrowser()
try {
 for(const route of ['A-Level','IB']){
  const context=await browser.newContext({viewport:{width:320,height:800},timezoneId:'America/Los_Angeles',reducedMotion:'reduce'})
  const page=await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror',err=>{console.error(err);process.exitCode=1})
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.clock.setFixedTime(new Date('2026-12-23T00:01:00+08:00'))
  await page.goto(base+'/plan',{waitUntil:'networkidle'})
  await page.locator('#qualification').selectOption(route)
  await button('Continue').click()
  await page.reload({waitUntil:'networkidle'})
  await button('See my plan').click()
  await expect(page.getByRole('main')).toContainText('23 Dec 2026')
  await expect(page.getByRole('main')).toContainText('6 universities')
  await expect(page.getByRole('main')).toContainText(route)
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:/Download .ics/}).click()
  const path='test-results/'+route+'.ics'
  await (await download).saveAs(path)
  const ics=await readFile(path,'utf8')
  assert.equal(ics.match(/BEGIN:VEVENT/g).length,8)
  assert(!ics.includes('20270203'))
  assert(ics.includes(route==='IB'?'20270218':'20270320'))
  // Exercise shared interactions once, with a different route for each.
  if(route==='A-Level'){
   await expect(page.locator('#uni-nus')).toContainText('ORD date not provided')
   await expect(page.locator('#uni-ntu')).toContainText('Opens on results release')
   await button('Progress').click()
   await page.locator('main select').first().selectOption('Reserved')
   await button('Overview').click()
   const returning=page.locator('[aria-labelledby="returning-title"]')
   await returning.getByRole('checkbox').first().check()
   await page.reload({waitUntil:'networkidle'})
   await expect(returning.getByRole('checkbox').first()).toBeChecked()
   await expect(returning.locator('a').first()).toHaveAttribute('href',/national-servicemen/)
  }else{
   await button('Next month').click()
   const grid=page.getByRole('grid')
   await grid.locator('[tabindex="0"]').focus()
   await page.keyboard.press('ArrowRight')
   await expect(grid.locator('[tabindex="0"]')).toBeFocused()
   await button('Next milestone').click()
  }
  for(const width of [320,768,1440]){
   await page.setViewportSize({width,height:900})
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
   assert.equal(overflow,0,route+' '+width)
  }
  const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()
  for(const v of violations){console.error(route,v.id,v.nodes[0].target,v.nodes[0].failureSummary);process.exitCode=1}
  for(const path of ['/sources','/compare']){
   await page.goto(base+path,{waitUntil:'networkidle'})
   const picker=button(route==='IB'?'IB':'Singapore A-Level')
   await picker.click()
   await expect(picker).toHaveAttribute('aria-pressed','true')
   await expect(page.locator('main')).toContainText(route==='IB'?(path==='/sources'?'2027-02-17':'17 Feb 2027'):path==='/sources'?'2027-02-18':'18 Feb 2027')
  }
  await context.close()
  console.log(route,'done')
 }
}finally{await browser.close()}

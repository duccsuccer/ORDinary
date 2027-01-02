import assert from 'node:assert/strict'
import {launchBrowser} from './browser.mjs'

const browser=await launchBrowser()
const base=process.env.BASE_URL||'http://localhost:3131'
const errors=[]
const metricsOf=async cdp=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
const median=xs=>{const a=[...xs].sort((x,y)=>x-y);return +a[Math.floor(a.length/2)].toFixed(1)}

async function plan(page){
  await page.goto(base+'/plan')
  await page.locator('#ord').fill('2028-05-15')
  await page.getByRole('button',{name:'Continue'}).click()
  await page.getByRole('button',{name:'See my plan'}).click()
  await page.getByText('Your university plan').waitFor()
}
const state=page=>page.evaluate(()=>{
  const root=document.documentElement
  const button=document.querySelector('.theme')
  const style=getComputedStyle(button)
  return {
    theme:root.dataset.theme,
    switching:root.classList.contains('theme-switch'),
    pressed:button.getAttribute('aria-pressed'),
    icon:button.querySelector('svg')?.getAttribute('class')||'',
    bg:getComputedStyle(document.body).backgroundColor,
    color:getComputedStyle(document.body).color,
    mainBg:getComputedStyle(document.querySelector('main')||document.body).backgroundColor,
    transitionProperty:style.transitionProperty,
    transitionDuration:style.transitionDuration,
    stored:localStorage.getItem('ord-theme'),
  }
})
const DARK={bg:'rgb(16, 17, 18)',color:'rgb(243, 244, 241)'}
const LIGHT={bg:'rgb(250, 251, 249)',color:'rgb(24, 26, 24)'}
const NORMAL_TRANSITION='color, background-color, border-color, box-shadow, opacity, translate, scale, rotate'

try{
  const normal=await browser.newContext({viewport:{width:1350,height:940},reducedMotion:'no-preference',timezoneId:'Asia/Singapore'})
  const page=await normal.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
  await plan(page)

  let s=await state(page)
  assert.equal(s.theme,'dark')
  assert.equal(s.pressed,'true')
  assert.match(s.icon,/lucide-sun/)
  assert.equal(s.bg,DARK.bg)
  assert.equal(s.color,DARK.color)
  assert.equal(s.mainBg,DARK.bg)
  assert.equal(s.switching,false)
  assert.equal(s.transitionProperty,NORMAL_TRANSITION)
  assert.match(s.transitionDuration,/0\.16s/)

  // Inspect the synchronous click handler before the next frames can run.
  s=await page.evaluate(()=>{
    document.querySelector('.theme').click()
    const root=document.documentElement
    const button=document.querySelector('.theme')
    const style=getComputedStyle(button)
    return {
      theme:root.dataset.theme,
      switching:root.classList.contains('theme-switch'),
      transitionProperty:style.transitionProperty,
      transitionDuration:style.transitionDuration,
      bg:getComputedStyle(document.body).backgroundColor,
    }
  })
  assert.equal(s.theme,'light')
  assert.equal(s.switching,true)
  assert.equal(s.transitionProperty,'none')
  assert.equal(s.transitionDuration,'0s')
  assert.equal(s.bg,LIGHT.bg)

  await page.waitForFunction(()=>!document.documentElement.classList.contains('theme-switch'))
  s=await state(page)
  assert.equal(s.theme,'light')
  assert.equal(s.pressed,'false')
  assert.match(s.icon,/lucide-moon/)
  assert.equal(s.bg,LIGHT.bg)
  assert.equal(s.color,LIGHT.color)
  assert.equal(s.mainBg,LIGHT.bg)
  assert.equal(s.stored,'light')
  assert.equal(s.switching,false)
  assert.equal(s.transitionProperty,NORMAL_TRANSITION)
  assert.match(s.transitionDuration,/0\.16s/)

  // Ordinary interaction feedback remains transitioned after a theme switch.
  const feedback=await page.evaluate(()=>[...document.querySelectorAll('main button, main a')].slice(0,4).map(el=>{
    const cs=getComputedStyle(el)
    return {property:cs.transitionProperty,duration:cs.transitionDuration}
  }))
  assert.ok(feedback.length>0)
  for(const row of feedback){
    assert.match(row.property,/background-color/)
    assert.match(row.duration,/0\.16s/)
  }

  // Offline theme switching still reaches the same final colours and icon.
  await normal.setOffline(true)
  await page.getByRole('button',{name:/mode$/}).click()
  await page.waitForFunction(()=>!document.documentElement.classList.contains('theme-switch'))
  s=await state(page)
  assert.equal(s.theme,'dark')
  assert.equal(s.pressed,'true')
  assert.match(s.icon,/lucide-sun/)
  assert.equal(s.bg,DARK.bg)
  assert.equal(s.color,DARK.color)
  assert.equal(s.stored,'dark')
  await normal.setOffline(false)

  // Reproducible 4x-CPU measurement on the populated planner (informational).
  const chromium=!process.env.BROWSER||['chromium','chrome'].includes(process.env.BROWSER.toLowerCase())
  if(chromium && process.argv.includes('--benchmark')){
    const cdp=await normal.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
    await cdp.send('Performance.enable')
    const N=4
    const m0=await metricsOf(cdp)
    const xs=[]
    for(let i=0;i<N;i++){
      await page.evaluate(()=>{
        window.__a=null
        document.addEventListener('click',e=>{
          if(window.__a) return
          window.__a={t:e.timeStamp}
          requestAnimationFrame(()=>requestAnimationFrame(()=>{window.__a.ms=performance.now()-window.__a.t}))
        },{capture:true,once:true})
      })
      await page.getByRole('button',{name:/mode$/}).click()
      await page.waitForFunction(()=>typeof window.__a?.ms==='number')
      xs.push(+(await page.evaluate(()=>window.__a.ms)).toFixed(1))
      await page.waitForTimeout(250)
    }
    const m1=await metricsOf(cdp)
    const recalc=+((m1.RecalcStyleDuration-m0.RecalcStyleDuration)/N*1000).toFixed(1)
    console.log('theme perf 4x: latency median='+median(xs)+'ms', 'recalc='+recalc+'ms/toggle', 'samples='+xs.join(','))
  }

  // Persisted theme survives reload.
  await page.getByRole('button',{name:/mode$/}).click()
  await page.waitForFunction(()=>!document.documentElement.classList.contains('theme-switch'))
  await page.reload({waitUntil:'networkidle'})
  s=await state(page)
  assert.equal(s.theme,'light')
  assert.equal(s.pressed,'false')
  assert.equal(s.bg,LIGHT.bg)

  await normal.close()

  const reduced=await browser.newContext({viewport:{width:1350,height:940},reducedMotion:'reduce'})
  const rp=await reduced.newPage()
  rp.setDefaultTimeout(12000)
  rp.on('pageerror',e=>errors.push(e.message))
  rp.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
  await rp.goto(base+'/',{waitUntil:'networkidle'})
  s=await rp.evaluate(()=>{
    document.querySelector('.theme').click()
    const root=document.documentElement
    const style=getComputedStyle(document.querySelector('.theme'))
    return {
      theme:root.dataset.theme,
      switching:root.classList.contains('theme-switch'),
      bg:getComputedStyle(document.body).backgroundColor,
      color:getComputedStyle(document.body).color,
      transitionProperty:style.transitionProperty,
      transitionDuration:style.transitionDuration,
    }
  })
  assert.equal(s.theme,'light')
  assert.equal(s.switching,false)
  assert.equal(s.bg,LIGHT.bg)
  assert.equal(s.color,LIGHT.color)
  assert.equal(s.transitionProperty,'none')
  assert.equal(s.transitionDuration,'0s')
  await rp.locator('.theme .lucide-moon').waitFor()
  s=await state(rp)
  assert.equal(s.theme,'light')
  assert.equal(s.switching,false)
  assert.match(s.icon,/lucide-moon/)
  assert.equal(s.bg,LIGHT.bg)
  assert.equal(s.transitionProperty,'none')
  assert.equal(s.transitionDuration,'0s')
  await reduced.close()

  assert.deepEqual(errors,[])
  console.log('Theme switching, final colours, icon, persistence, offline, reduced motion and feedback transitions passed')
}finally{await browser.close()}

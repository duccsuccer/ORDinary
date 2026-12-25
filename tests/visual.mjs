import AxeBuilder from '@axe-core/playwright'
import {launchBrowser} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('test-results',{recursive:true})
const browser=await launchBrowser()
try{
const context=await browser.newContext({reducedMotion:'reduce'})
const page=await context.newPage()
page.on('pageerror',error=>{console.error(error);process.exitCode=1})
for(const path of (process.argv.length>2 ? process.argv.slice(2) : ["","plan","compare","sources"])){
 await page.goto((process.env.BASE_URL||'http://localhost:3131')+'/'+path,{waitUntil:'networkidle'})
 for(const width of [320,768,1440]){
  await page.setViewportSize({width,height:900})
  if(width!==768)await page.screenshot({path:'test-results/'+path+width+'.png'})
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)){console.error('overflow',path,width);process.exitCode=1}
  if(path==='sources' && width===320){
    const pinned=await page.getByRole('region',{name:'University evidence coverage matrix'}).evaluate(matrix=>{
      const rows=[...matrix.querySelectorAll('tbody tr')]
      const bounds=matrix.getBoundingClientRect()
      matrix.scrollLeft=matrix.scrollWidth
      const visible=matrix.scrollLeft>0 && rows.length>0 && rows.every(row=>{
        const rect=row.querySelector('th[scope="row"] a')?.getBoundingClientRect()
        return rect && rect.width>0 && rect.left>=bounds.left && rect.right<=bounds.right
      })
      matrix.scrollLeft=0
      return visible
    })
    assert.ok(pinned,'Keep university IDs visible when scrolling the Sources table')
  }
  const wrapped=await page.evaluate(()=>{
    const links=[...document.querySelectorAll('.navPlan, .qual-picker button')]
    const options=[...document.querySelectorAll('.qual-picker button')]
    return links.some(el=>{
      const range=document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().height > el.clientHeight
    }) || options.some(el=>el.offsetTop!==options[0].offsetTop)
  })
  if(wrapped){console.error('wrapped navigation or qualification options',path,width);process.exitCode=1}
 }
 for(const mode of ['dark','light']){
  if(mode==='light')await page.getByRole('button',{name:'Dark mode'}).click()
  await page.waitForTimeout(300)
  const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()
  for(const v of violations){console.log(path,mode,v.id,v.nodes.slice(0,3).map(n=>n.target));process.exitCode=1}
  if(mode==='light'){
   await page.screenshot({path:'test-results/'+path+'light.png'})
   await page.getByRole('button',{name:'Dark mode'}).click()
  }
 }
}
}finally{await browser.close()}

import {chromium} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {mkdir} from 'node:fs/promises'
await mkdir('test-results',{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
try{
const context=await browser.newContext()
const page=await context.newPage()
page.on('pageerror',error=>{console.error(error);process.exitCode=1})
for(const path of process.argv.slice(2)){
 await page.goto((process.env.BASE_URL||'http://localhost:3127')+'/'+path,{waitUntil:'networkidle'})
 for(const width of [320,390,430,768,1024,1440,1920]){
  await page.setViewportSize({width,height:900})
  await page.screenshot({path:'test-results/'+path+width+'.png'})
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)){console.error('overflow',path,width);process.exitCode=1}
 }
 for(const mode of ['light','dark']){
  if(mode==='dark')await page.getByRole('button',{name:'Dark mode'}).click()
  await page.waitForTimeout(300)
  const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()
  for(const v of violations){console.log(path,mode,v.id,v.nodes.slice(0,3).map(n=>n.target));process.exitCode=1}
  if(mode==='dark'){
   await page.screenshot({path:'test-results/'+path+'dark.png'})
   await page.getByRole('button',{name:'Dark mode'}).click()
  }
 }
}
}finally{await browser.close()}

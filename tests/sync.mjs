import {expect} from '@playwright/test'
import {launchBrowser} from './browser.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const BASE=(process.env.BASE_URL||'http://localhost:3131').replace(/\/$/,'')
const NOW=new Date('2026-12-23T10:00:00+08:00')
const [INITIAL,A_EDIT,B_EDIT,OFFLINE,CLOUD,A_LOAD,A_KEEP,B_STALE,AFTER_UNLINK,STALE_TAB,QUOTA_CLOUD,INCOMING_PREV]=[
  'Initial NUS draft [sync-init-1]','Device A edit [sync-a-2]','Device B edit [sync-b-3]','Offline draft [sync-offline-4]',
  'Newer cloud plan [sync-cloud-5]','Device A conflict draft [sync-load-6]','Device A kept draft [sync-keep-7]',
  'Old device edit after rotation [sync-stale-8]','After unlink note [sync-unlink-9]','Stale tab edit [sync-stale-tab-10]',
  'Quota cloud update [sync-quota-11]','Previous local plan [sync-incoming-12]',
]
function createMock(){
  const rows=new Map(), offline=new Set(), requests=[]
  const reply=(route,record,status,body)=>{
    record.status=status
    return route.fulfill({status,...(body===undefined?{}:{contentType:'application/json',body:JSON.stringify(body)})})
  }
  const handle=async(route,label)=>{
    const req=route.request(), endpoint=new URL(req.url()).pathname.split('/').at(-1), raw=req.postData()||''
    const body=raw?JSON.parse(raw):null, headers=req.headers(), record={label,method:req.method(),endpoint,url:req.url(),raw,body,headers,status:0}
    requests.push(record)
    if(req.method()==='GET'&&endpoint==='status') return reply(route,record,200,{enabled:true})
    if(offline.has(label)) return reply(route,record,503,{error:'unavailable'})
    const current=body&&rows.get(body.sync_id)
    if(req.method()==='POST'&&endpoint==='pull') return current?reply(route,record,200,current):reply(route,record,404,{error:'not_found'})
    if(req.method()==='POST'&&endpoint==='delete'){
      if(!current||headers['if-match']!==`"${current.revision}"`) return reply(route,record,409,{error:'precondition_failed'})
      rows.delete(body.sync_id); return reply(route,record,204)
    }
    if(req.method()!=='POST'||endpoint!=='push') return reply(route,record,404,{error:'not_found'})
    if((current?.revision??0)!==body.expected_revision) return reply(route,record,409,{error:'conflict'})
    const revision=(current?.revision??0)+1
    const row={ciphertext:body.ciphertext,iv:body.iv,schema_version:body.schema_version,revision,
      updated_at:new Date(Date.UTC(2026,11,23,2,0,revision)).toISOString()}
    rows.set(body.sync_id,row)
    return reply(route,record,200,{revision,updated_at:row.updated_at})
  }
  return {rows,offline,requests,handle}
}
const mock=createMock(), errors=[], sensitive=[]
let id=''
const browser=await launchBrowser()
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const plan=page=>page.evaluate(()=>localStorage.getItem('ordinary.plan.v1'))
const syncStore=page=>page.evaluate(()=>localStorage.getItem('ordinary.sync.v1'))
const note=page=>page.locator('main textarea').first()
const rev=()=>mock.rows.get(id)?.revision??0
async function share(page){ await button(page,'Share plan').click(); await expect(page.locator('#share-heading')).toBeVisible() }
async function openAt(url,label){
  const context=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await context.route('**/api/sync/*',route=>mock.handle(route,label))
  const page=await context.newPage(); page.setDefaultTimeout(8000); await page.clock.setFixedTime(NOW)
  page.on('pageerror',error=>errors.push(error.message)); page.on('dialog',dialog=>void dialog.accept())
  await page.goto(url); return page
}
async function failWrites(page,key){
  await page.evaluate(key=>{
    const original=localStorage.setItem.bind(localStorage)
    localStorage.setItem=(name,value)=>{ if(name===key) throw new DOMException('Quota exceeded','QuotaExceededError'); return original(name,value) }
  },key)
}
async function edit(page,text){
  await button(page,'Progress').click(); await expect(note(page)).toBeVisible(); await note(page).fill(text)
  await expect(note(page)).toHaveValue(text); await expect.poll(()=>plan(page)).toContain(text)
}
async function focus(page,online=false){
  await page.bringToFront(); await page.evaluate(online=>{ if(online) window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')) },online)
}
async function conflict(page,cloud,local,load,expectedCloud){
  const revision=(mock.rows.get(id)?.revision??0)+1
  mock.rows.set(id,{...cloud,revision,updated_at:new Date(Date.UTC(2026,11,23,3,0,revision)).toISOString()})
  await edit(page,local); const alert=page.getByRole('alert',{name:'Sync conflict'}); await expect(alert).toBeVisible()
  await share(page); await expect(button(page,'Rotate sync link')).toBeDisabled()
  if(!load){
    await button(page,'Edit answers').click(); await expect(button(page,'Back to my plan')).toBeVisible()
    await button(page,"Keep this device's plan").click()
    await expect(page.getByText('Finish editing before keeping local changes.')).toBeVisible(); await expect(alert).toBeVisible()
    await button(page,'Back to my plan').click(); await expect(page.getByText('Your university plan',{exact:true})).toBeVisible()
  }
  let resolved
  if(load){
    await page.route('**/api/sync/pull',async route=>{ await new Promise(resolve=>setTimeout(resolve,400)); await mock.handle(route,'A') })
    await button(page,'Load newer cloud plan').click()
    await expect(button(page,'Load newer cloud plan')).toBeDisabled(); await expect(button(page,"Keep this device's plan")).toBeDisabled()
    resolved=expectedCloud
  }
  else{ await button(page,"Keep this device's plan").click(); resolved=local }
  await expect(alert).toBeHidden(); if(load) await page.unroute('**/api/sync/pull')
  await button(page,'Progress').click(); await expect(note(page)).toHaveValue(resolved)
  await share(page); await expect(button(page,'Rotate sync link')).toBeEnabled()
  if(!load){ await expect.poll(rev).toBeGreaterThan(revision); await expect.poll(()=>mock.rows.get(id)?.ciphertext).not.toBe(cloud.ciphertext) }
}
try{
  const contextA=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextA.addInitScript(()=>{ Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text}}}) })
  const pageA=await contextA.newPage(); pageA.setDefaultTimeout(8000); await pageA.clock.setFixedTime(NOW)
  pageA.on('pageerror',error=>errors.push(error.message)); pageA.on('dialog',dialog=>void dialog.accept())
  // Zero-config: sync unavailable until the mock service is enabled.
  await pageA.goto(BASE+'/plan')
  await pageA.locator('#qualification').waitFor()
  await button(pageA,'Continue').click(); await button(pageA,'See my plan').click()
  await expect(pageA.getByText('Your university plan',{exact:true})).toBeVisible()
  await share(pageA); await expect(pageA.locator('#sync-heading')).toHaveCount(0)
  await expect(button(pageA,'Sync across devices')).toHaveCount(0)
  await contextA.route('**/api/sync/*',route=>mock.handle(route,'A'))
  await pageA.reload()
  await expect(pageA.getByText('Your university plan',{exact:true})).toBeVisible()
  await edit(pageA,INITIAL); await share(pageA); await button(pageA,'Sync across devices').click()
  await expect.poll(()=>mock.rows.size).toBe(1)
  id=[...mock.rows.keys()][0]; await expect.poll(rev).toBe(1)
  const syncInput=pageA.locator('#sync-url'), qr=pageA.locator('svg[aria-label="Private sync QR code"]')
  await expect(syncInput).toBeVisible()
  const linkA=await syncInput.inputValue(), secretA=new URLSearchParams(new URL(linkA).hash.slice(1)).get('sync')
  assert.ok(secretA); assert.equal(new URL(pageA.url()).hash.includes('sync='),false); sensitive.push(secretA,linkA)
  await expect(pageA.locator('#sync-heading')).toBeVisible(); await expect(qr).toBeVisible()
  await button(pageA,'Copy Private Sync Link').click(); await expect.poll(()=>pageA.evaluate(()=>window.__copied)).toBe(linkA)
  // Revisit hides link/QR; explicit reveal works.
  await button(pageA,'Overview').click(); await share(pageA)
  await expect(syncInput).toBeHidden(); await expect(qr).toBeHidden()
  await button(pageA,'Show Private Sync Link').click(); await expect(syncInput).toHaveValue(linkA); await expect(qr).toBeVisible()
  // Storage, backup and read-only share link privacy.
  const initialPlan=await plan(pageA); expect(initialPlan).toContain(INITIAL); expect(await syncStore(pageA)).toContain(secretA)
  const download=pageA.waitForEvent('download'); await button(pageA,'Download backup').click()
  const backup=await readFile(await (await download).path(),'utf8'); expect(backup).toContain(INITIAL)
  for(const secret of [secretA,linkA,id]) for(const text of [initialPlan,backup]) expect(text).not.toContain(secret)
  await button(pageA,'Create share link').click(); const shareUrl=pageA.locator('#share-url')
  await expect(shareUrl).toBeVisible(); const shareLink=await shareUrl.inputValue()
  const decodedShare=Buffer.from(new URL(shareLink).hash.split('#share=')[1],'base64url').toString('utf8')
  assert.deepEqual(JSON.parse(decodedShare),{v:1,ids:['NUS','NTU','SMU','SIT','SUTD','SUSS']})
  for(const value of [secretA,linkA,id,INITIAL]) expect(shareLink+decodedShare).not.toContain(value)
  const contextB=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextB.route('**/api/sync/*',route=>mock.handle(route,'B'))
  const pageB=await contextB.newPage(); pageB.setDefaultTimeout(8000)
  pageB.on('pageerror',error=>errors.push(error.message)); pageB.on('dialog',dialog=>void dialog.accept()); await pageB.clock.setFixedTime(NOW)
  await pageB.goto(linkA)
  await expect(pageB.getByText('Your university plan',{exact:true})).toBeVisible()
  await expect.poll(()=>pageB.evaluate(()=>location.hash)).toBe('')
  await expect.poll(()=>plan(pageB)).toContain(INITIAL)
  expect(await plan(pageB)).not.toContain(secretA)
  await button(pageB,'Progress').click(); await expect(note(pageB)).toHaveValue(INITIAL)
  // Two-device edits and focus pulls.
  await edit(pageA,A_EDIT); await focus(pageA); await expect.poll(rev).toBeGreaterThan(1)
  const afterA=await rev()
  await focus(pageB); await expect(note(pageB)).toHaveValue(A_EDIT)
  await edit(pageB,B_EDIT); await focus(pageB); await expect.poll(rev).toBeGreaterThan(afterA)
  const afterB=await rev()
  await focus(pageA); await expect(note(pageA)).toHaveValue(B_EDIT)
  // Offline 503; reload keeps edits; focus/online retries pending push.
  mock.offline.add('B')
  const failCount=()=>mock.requests.filter(request=>request.label==='B'&&request.endpoint==='push'&&request.status===503).length
  const failedBefore=failCount(); await edit(pageB,OFFLINE); await focus(pageB)
  await expect.poll(failCount).toBeGreaterThan(failedBefore)
  await pageB.reload(); await expect(pageB.getByText('Your university plan',{exact:true})).toBeVisible()
  await button(pageB,'Progress').click(); await expect(note(pageB)).toHaveValue(OFFLINE); expect(await rev()).toBe(afterB)
  mock.offline.delete('B'); await focus(pageB,true); await expect.poll(rev).toBeGreaterThan(afterB)
  const afterOffline=await rev(); await focus(pageA); await expect(note(pageA)).toHaveValue(OFFLINE)
  // Valid 409 conflicts: load newer cloud or keep local.
  const olderCloud={...mock.rows.get(id)}
  await edit(pageB,CLOUD); await focus(pageB); await expect.poll(rev).toBeGreaterThan(afterOffline)
  const newerCloud={...mock.rows.get(id)}
  await conflict(pageA,newerCloud,A_LOAD,true,CLOUD)
  await conflict(pageA,olderCloud,A_KEEP,false)
  await focus(pageB); await expect(note(pageB)).toHaveValue(A_KEEP)
  // Rotate: confirm accepted, new link/secret/id, old row deleted.
  await share(pageA); await expect(syncInput).toBeHidden()
  const oldId=id, oldRevision=mock.rows.get(oldId).revision; await button(pageA,'Rotate sync link').click()
  await expect.poll(()=>mock.rows.has(oldId)).toBe(false); await expect.poll(()=>mock.rows.size).toBe(1)
  id=[...mock.rows.keys()][0]; assert.notEqual(id,oldId); await expect.poll(rev).toBe(1)
  const deletion=mock.requests.find(request=>request.label==='A'&&request.endpoint==='delete'&&request.status===204)
  expect(deletion?.body?.sync_id).toBe(oldId); expect(deletion?.headers['if-match']).toBe(`"${oldRevision}"`)
  if(await button(pageA,'Show Private Sync Link').isVisible()) await button(pageA,'Show Private Sync Link').click()
  await expect(syncInput).toBeVisible(); await expect.poll(()=>syncInput.inputValue()).not.toBe(linkA)
  let linkNew=await syncInput.inputValue(), secretNew=new URLSearchParams(new URL(linkNew).hash.slice(1)).get('sync')
  assert.ok(secretNew); assert.notEqual(secretNew,secretA); sensitive.push(secretNew,linkNew); await expect(pageA.locator('#sync-heading')).toBeVisible(); await expect(qr).toBeVisible()
  await expect.poll(()=>syncStore(pageA)).not.toContain(secretA)
  expect(await syncStore(pageA)).toContain(secretNew); expect(await plan(pageA)).not.toContain(secretNew)
  // Second rotate: old row deleted elsewhere returns 409; only the new link remains active.
  const previousSecret=secretNew, secondOldId=id
  await pageA.route('**/api/sync/delete',async route=>{ const {sync_id}=route.request().postDataJSON(); mock.rows.delete(sync_id); await route.fulfill({status:409,contentType:'application/json',body:'{"error":"conflict"}'}) })
  await button(pageA,'Rotate sync link').click()
  await expect(pageA.getByText('The old sync copy was already deleted elsewhere, so only the new link is active.')).toBeVisible()
  expect(mock.rows.has(secondOldId)).toBe(false); await expect.poll(()=>mock.rows.size).toBe(1)
  id=[...mock.rows.keys()][0]; assert.notEqual(id,secondOldId); await expect.poll(rev).toBe(1)
  await pageA.unroute('**/api/sync/delete')
  await expect.poll(()=>syncInput.inputValue()).not.toBe(linkNew)
  linkNew=await syncInput.inputValue(); secretNew=new URLSearchParams(new URL(linkNew).hash.slice(1)).get('sync'); assert.ok(secretNew); sensitive.push(secretNew,linkNew)
  await expect.poll(()=>syncStore(pageA)).toContain(secretNew); expect(await syncStore(pageA)).not.toContain(previousSecret)
  // Old device B cannot recreate the deleted row by focusing or editing.
  const newRow={...mock.rows.get(id)}, pushesB=mock.requests.filter(request=>request.label==='B'&&request.endpoint==='push').length
  await focus(pageB); await expect(pageB.getByText(/Cloud copy deleted/)).toBeVisible()
  await edit(pageB,B_STALE); await focus(pageB)
  expect(mock.rows.has(oldId)).toBe(false); expect(mock.rows.get(id)).toEqual(newRow); expect(mock.requests.filter(request=>request.label==='B'&&request.endpoint==='push').length).toBe(pushesB)
  await share(pageB); await expect(button(pageB,'Show Private Sync Link')).toHaveCount(0); await expect(button(pageB,'Rotate sync link')).toHaveCount(0)
  await expect(button(pageB,'Unlink this device')).toBeVisible(); await button(pageB,'Unlink this device').click()
  await expect.poll(()=>syncStore(pageB)).toBeNull(); expect(await plan(pageB)).toContain(B_STALE)
  // Open a second tab in A while linked; it shares metadata with the original tab.
  const pageA2=await contextA.newPage(); pageA2.setDefaultTimeout(8000); await pageA2.clock.setFixedTime(NOW); pageA2.on('pageerror',error=>errors.push(error.message))
  await pageA2.goto(BASE+'/plan'); await expect(pageA2.getByText('Your university plan',{exact:true})).toBeVisible()
  const sharedPlan=await plan(pageA2)
  await share(pageA2); await expect(pageA2.locator('#sync-heading')).toBeVisible(); await expect(button(pageA2,'Rotate sync link')).toBeVisible()
  // Unlink stops syncing this device but keeps local data.
  const pushesAtUnlink=mock.requests.filter(request=>request.label==='A'&&request.endpoint==='push').length
  await button(pageA,'Unlink this device').click(); await expect(button(pageA,'Sync across devices')).toBeVisible()
  await expect(syncInput).toBeHidden(); await expect.poll(async()=>(await syncStore(pageA))??'').not.toContain(secretNew)
  const cipherBefore=mock.rows.get(id).ciphertext
  await edit(pageA,AFTER_UNLINK); await focus(pageA,true); await pageA.reload()
  await expect(pageA.getByText('Your university plan',{exact:true})).toBeVisible()
  await button(pageA,'Progress').click(); await expect(note(pageA)).toHaveValue(AFTER_UNLINK)
  await share(pageA); await expect(button(pageA,'Sync across devices')).toBeVisible(); await expect(syncInput).toHaveCount(0)
  expect(mock.rows.get(id)?.ciphertext).toBe(cipherBefore)
  expect(mock.requests.filter(request=>request.label==='A'&&request.endpoint==='push').length).toBe(pushesAtUnlink)
  // Editing the stale tab after unlink must not resurrect metadata or upload.
  const staleRow={...mock.rows.get(id)}, stalePushes=mock.requests.filter(request=>request.endpoint==='push').length
  await pageA2.evaluate(raw=>localStorage.setItem('ordinary.plan.v1',raw),sharedPlan)
  await edit(pageA2,STALE_TAB); await focus(pageA2,true); await share(pageA2)
  expect(await syncStore(pageA2)).toBeNull(); expect(await syncStore(pageA)).toBeNull(); expect(mock.rows.get(id)).toEqual(staleRow)
  expect(mock.requests.filter(request=>request.endpoint==='push').length).toBe(stalePushes)
  // Mixed fragments in a clean context must not link, upload or store the secret.
  const mixed=await browser.newContext({viewport:{width:1280,height:900}}); await mixed.route('**/api/sync/*',route=>mock.handle(route,'M'))
  const pageM=await mixed.newPage(); pageM.setDefaultTimeout(8000); await pageM.clock.setFixedTime(NOW); pageM.on('pageerror',error=>errors.push(error.message))
  await pageM.goto(BASE+'/plan#sync='+secretA+'&share='+new URL(shareLink).hash.split('#share=')[1])
  await expect.poll(()=>pageM.evaluate(()=>location.hash)).toBe('')
  await pageM.locator('#qualification').waitFor(); await button(pageM,'Continue').click(); await button(pageM,'See my plan').click()
  await expect(pageM.getByText('Your university plan',{exact:true})).toBeVisible()
  await share(pageM); await expect(button(pageM,'Sync across devices')).toBeVisible(); await expect(pageM.locator('#sync-url')).toHaveCount(0)
  expect(await syncStore(pageM)).toBeNull(); expect(mock.requests.filter(request=>request.label==='M'&&request.endpoint!=='status')).toHaveLength(0)
  expect(await pageM.evaluate(secret=>Object.keys(localStorage).some(key=>localStorage.getItem(key)?.includes(secret)),secretA)).toBe(false)
  // Blocked local saving prevents enabling sync with an honest status and no upload.
  await failWrites(pageM,'ordinary.plan.v1')
  await button(pageM,'Progress').click(); await expect(note(pageM)).toBeVisible(); await note(pageM).fill(INCOMING_PREV)
  await expect(pageM.getByText(/Local saving failed/)).toBeVisible()
  await share(pageM); await button(pageM,'Sync across devices').click()
  await expect(pageM.getByText('Resolve the saving warning or finish editing before turning on sync.')).toBeVisible()
  expect(await syncStore(pageM)).toBeNull(); expect(mock.requests.filter(request=>request.label==='M'&&!['status','pull'].includes(request.endpoint))).toHaveLength(0)
  await pageM.reload(); await expect(pageM.getByText('Your university plan',{exact:true})).toBeVisible()
  // Quota failure on plan storage during focus pull keeps local plan and sync revision.
  const pageD=await openAt(linkNew,'D'); await expect(pageD.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>plan(pageD)).toContain(A_KEEP)
  await button(pageD,'Progress').click(); await expect(note(pageD)).toHaveValue(A_KEEP)
  const pageQ=await openAt(linkNew,'Q'); await expect(pageQ.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>plan(pageQ)).toContain(A_KEEP)
  await button(pageQ,'Progress').click(); await expect(note(pageQ)).toHaveValue(A_KEEP)
  const quotaPlan=await plan(pageQ), quotaRev=JSON.parse(await syncStore(pageQ)).revision
  await edit(pageD,QUOTA_CLOUD); await focus(pageD); await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(quotaRev)
  await failWrites(pageQ,'ordinary.plan.v1')
  const qPulls=mock.requests.filter(request=>request.label==='Q'&&request.endpoint==='pull').length
  await focus(pageQ); await expect.poll(()=>mock.requests.filter(request=>request.label==='Q'&&request.endpoint==='pull').length).toBeGreaterThan(qPulls)
  await expect(pageQ.getByText(/could not save the cloud plan|Local saving failed/i)).toBeVisible()
  expect(await plan(pageQ)).toBe(quotaPlan); await expect(note(pageQ)).toHaveValue(A_KEEP)
  expect(JSON.parse(await syncStore(pageQ)).revision).toBe(quotaRev)
  await pageQ.reload()
  await expect(pageQ.getByText('Your university plan',{exact:true})).toBeVisible()
  await button(pageQ,'Progress').click(); await expect(note(pageQ)).toHaveValue(QUOTA_CLOUD)
  await expect.poll(()=>plan(pageQ)).toContain(QUOTA_CLOUD)
  await expect.poll(async()=>JSON.parse(await syncStore(pageQ)).revision).toBe(quotaRev+1)
  // Failed sync metadata write on incoming link keeps prior local plan; reload then retry works.
  const pageI=await openAt(BASE+'/plan','I')
  await pageI.locator('#qualification').waitFor(); await button(pageI,'Continue').click(); await button(pageI,'See my plan').click(); await edit(pageI,INCOMING_PREV)
  await failWrites(pageI,'ordinary.sync.v1')
  const incomingHash=new URL(linkNew).hash, incomingPulls=()=>mock.requests.filter(request=>request.label==='I'&&request.endpoint==='pull').length
  const iBefore=incomingPulls(); await pageI.evaluate(hash=>{location.hash=hash},incomingHash); await expect.poll(incomingPulls).toBeGreaterThan(iBefore)
  await expect(pageI.getByText(/could not save.*sync|sync paused/i)).toBeVisible()
  await expect.poll(()=>pageI.evaluate(()=>location.hash)).toBe('')
  expect(await syncStore(pageI)).toBeNull(); expect(await plan(pageI)).toContain(INCOMING_PREV); expect(await plan(pageI)).not.toContain(QUOTA_CLOUD)
  await expect(note(pageI)).toHaveValue(INCOMING_PREV)
  await share(pageI); await expect(button(pageI,'Sync across devices')).toBeVisible(); await expect(pageI.locator('#sync-url')).toHaveCount(0)
  const iStatuses=mock.requests.filter(request=>request.label==='I'&&request.endpoint==='status').length
  await pageI.reload()
  await expect.poll(()=>mock.requests.filter(request=>request.label==='I'&&request.endpoint==='status').length).toBeGreaterThan(iStatuses)
  await expect(pageI.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>plan(pageI)).toContain(INCOMING_PREV)
  await pageI.evaluate(hash=>{location.hash=hash},incomingHash)
  await expect.poll(()=>plan(pageI)).toContain(QUOTA_CLOUD); await expect.poll(()=>syncStore(pageI)).toContain(secretNew)
  await button(pageI,'Progress').click(); await expect(note(pageI)).toHaveValue(QUOTA_CLOUD)
  await expect.poll(()=>pageI.evaluate(()=>location.hash)).toBe('')
  // Linked page with server status disabled can still unlink without exposing or rotating its link.
  let disabledStatuses=0
  await pageI.route('**/api/sync/status',route=>{ disabledStatuses++; return route.fulfill({status:200,contentType:'application/json',body:'{"enabled":false}'}) })
  await pageI.reload(); await expect.poll(()=>disabledStatuses).toBeGreaterThan(0)
  await expect(pageI.getByText('Your university plan',{exact:true})).toBeVisible(); await share(pageI)
  await expect(button(pageI,'Unlink this device')).toBeVisible(); await expect(button(pageI,'Show Private Sync Link')).toHaveCount(0)
  await expect(button(pageI,'Rotate sync link')).toHaveCount(0); await expect(pageI.locator('#sync-url')).toHaveCount(0)
  expect(await plan(pageI)).toContain(QUOTA_CLOUD)
  await button(pageI,'Unlink this device').click(); await expect.poll(()=>syncStore(pageI)).toBeNull()
  await button(pageI,'Progress').click(); await expect(note(pageI)).toHaveValue(QUOTA_CLOUD)
  // Declining a new private link on a clean device stores no metadata and uploads nothing; retry can accept.
  const rowBeforeJ={...mock.rows.get(id)}
  const contextJ=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextJ.route('**/api/sync/*',route=>mock.handle(route,'J'))
  const pageJ=await contextJ.newPage(); pageJ.setDefaultTimeout(8000); await pageJ.clock.setFixedTime(NOW); pageJ.on('pageerror',error=>errors.push(error.message))
  let declined=0; pageJ.once('dialog',dialog=>{ declined++; void dialog.dismiss() }); await pageJ.goto(linkNew)
  await expect.poll(()=>declined).toBe(1); await expect(pageJ.getByText(/not opened|not accepted|unchanged|declined|cancel/i)).toBeVisible()
  await expect.poll(()=>pageJ.evaluate(()=>location.hash)).toBe('')
  expect(await syncStore(pageJ)).toBeNull(); expect(await plan(pageJ)).not.toContain(QUOTA_CLOUD)
  expect(mock.requests.filter(request=>request.label==='J'&&request.endpoint==='push')).toHaveLength(0); expect(mock.rows.get(id)).toEqual(rowBeforeJ)
  pageJ.on('dialog',dialog=>void dialog.accept()); await pageJ.goto(linkNew)
  await expect(pageJ.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>plan(pageJ)).toContain(QUOTA_CLOUD)
  await expect.poll(()=>syncStore(pageJ)).toContain(secretNew); await expect.poll(()=>pageJ.evaluate(()=>location.hash)).toBe('')
  // Pending corrupt local plan surfaces conflict across reloads without upload; loading cloud restores the existing revision.
  const invalidPlan='{"version":1,"answers":', metaJ=JSON.parse(await syncStore(pageJ)), rowBeforeRecovery={...mock.rows.get(id)}, pushesBeforeRecovery=mock.requests.filter(request=>request.endpoint==='push').length
  await pageJ.evaluate(({invalidPlan,metaJ})=>{ localStorage.setItem('ordinary.plan.v1',invalidPlan); localStorage.setItem('ordinary.sync.v1',JSON.stringify({...metaJ,pending:true})) },{invalidPlan,metaJ})
  const recoveryPrompt=pageJ.getByRole('alert',{name:'Sync conflict'}), recovery=()=>pageJ.evaluate(()=>localStorage.getItem('ordinary.plan.v1.recovery'))
  await pageJ.reload(); await expect(recoveryPrompt).toBeVisible(); await expect.poll(recovery).toBe(invalidPlan)
  expect(mock.rows.get(id)).toEqual(rowBeforeRecovery); expect(mock.requests.filter(request=>request.endpoint==='push').length).toBe(pushesBeforeRecovery)
  await pageJ.reload(); await expect(recoveryPrompt).toBeVisible(); await expect.poll(recovery).toBe(invalidPlan)
  expect(mock.rows.get(id)).toEqual(rowBeforeRecovery); expect(mock.requests.filter(request=>request.endpoint==='push').length).toBe(pushesBeforeRecovery)
  await button(pageJ,'Load newer cloud plan').click(); await expect(recoveryPrompt).toBeHidden()
  await expect.poll(()=>plan(pageJ)).toContain(QUOTA_CLOUD); await button(pageJ,'Progress').click(); await expect(note(pageJ)).toHaveValue(QUOTA_CLOUD)
  const metaAfter=JSON.parse(await syncStore(pageJ)); expect(metaAfter.pending).toBe(false); expect(metaAfter.revision).toBe(metaJ.revision)
  expect(mock.rows.get(id)).toEqual(rowBeforeRecovery); expect(mock.requests.filter(request=>request.endpoint==='push').length).toBe(pushesBeforeRecovery)
  // Routine same-secret sync writes in another tab must not pause or clear this linked tab.
  const contextK=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextK.route('**/api/sync/*',route=>mock.handle(route,'K'))
  const pageK1=await contextK.newPage(); pageK1.setDefaultTimeout(8000); await pageK1.clock.setFixedTime(NOW); pageK1.on('pageerror',error=>errors.push(error.message)); pageK1.on('dialog',dialog=>void dialog.accept())
  await pageK1.goto(linkNew); await expect(pageK1.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageK1)).toContain(secretNew)
  const pageK2=await contextK.newPage(); pageK2.setDefaultTimeout(8000); await pageK2.clock.setFixedTime(NOW); pageK2.on('pageerror',error=>errors.push(error.message))
  await pageK2.goto(BASE+'/plan'); await expect(pageK2.getByText('Your university plan',{exact:true})).toBeVisible(); await share(pageK2)
  await expect(pageK2.getByText(/Up to date|Updated from the cloud plan/i)).toBeVisible()
  await expect(button(pageK2,'Rotate sync link')).toBeVisible(); await expect(button(pageK2,'Unlink this device')).toBeVisible()
  await pageK2.evaluate(()=>{ window.__syncStorageSeen=0; window.addEventListener('storage',event=>{ if(event.key==='ordinary.sync.v1') window.__syncStorageSeen++ }) })
  const tabRev=JSON.parse(await syncStore(pageK2)).revision, k2Plan=await plan(pageK2), pageJRowId=id
  await edit(pageK1,QUOTA_CLOUD+' tabs'); await focus(pageK1); await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(tabRev)
  await expect.poll(()=>pageK2.evaluate(()=>window.__syncStorageSeen)).toBeGreaterThan(0)
  await expect(button(pageK2,'Unlink this device')).toBeVisible(); await expect(button(pageK2,'Rotate sync link')).toBeVisible()
  await expect(pageK2.getByText(/cleared in another tab/i)).toHaveCount(0); expect(await syncStore(pageK2)).toContain(secretNew)
  // Equal-revision pull detects an edit saved while paused after another tab rotated the link.
  let k2BusyRequests=0; pageK2.on('request',request=>{ const path=new URL(request.url()).pathname; if(path.startsWith('/api/sync/')&&!path.endsWith('/status')) k2BusyRequests++ })
  await share(pageK1); const kOldId=id, kOldSecret=secretNew
  await button(pageK1,'Rotate sync link').click()
  await expect.poll(()=>mock.rows.has(kOldId)).toBe(false); await expect.poll(()=>mock.rows.size).toBe(1)
  id=[...mock.rows.keys()][0]; await expect.poll(rev).toBe(1)
  await expect.poll(()=>syncStore(pageK1)).not.toContain(kOldSecret)
  const kMeta=JSON.parse(await syncStore(pageK1)); secretNew=kMeta.secret; linkNew=BASE+'/plan#sync='+secretNew; assert.notEqual(secretNew,kOldSecret); sensitive.push(secretNew,linkNew)
  await expect(pageK2.getByText(/cleared in another tab/i)).toBeVisible()
  await expect(button(pageK2,'Sync across devices')).toBeVisible(); await expect(button(pageK2,'Sync across devices')).toBeDisabled(); expect(k2BusyRequests).toBe(0)
  await pageK2.evaluate(raw=>localStorage.setItem('ordinary.plan.v1',raw),k2Plan); await edit(pageK2,QUOTA_CLOUD+' k2')
  const kPushes=mock.requests.filter(request=>request.endpoint==='push').length
  await pageK2.reload(); await expect(pageK2.getByText('Your university plan',{exact:true})).toBeVisible()
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(1)
  await button(pageK2,'Progress').click(); await expect(note(pageK2)).toHaveValue(QUOTA_CLOUD+' k2')
  expect(mock.requests.filter(request=>request.endpoint==='push').length).toBeGreaterThan(kPushes)
  // Corrupt sync metadata shows a working unlink panel without a dead enable button, then checks availability after unlink.
  const pageT=await openAt(linkNew,'T'); await expect(pageT.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageT)).toContain(secretNew)
  await pageT.evaluate(()=>localStorage.setItem('ordinary.sync.v1','{bad')); await pageT.reload(); await expect(pageT.getByText(/Saved sync settings are unreadable/)).toBeVisible()
  await share(pageT); await expect(pageT.getByText('This device is linked, but sync is not active right now. Your plan stays in this browser.')).toBeVisible()
  await expect(button(pageT,'Unlink this device')).toBeVisible(); await expect(button(pageT,'Sync across devices')).toHaveCount(0)
  await button(pageT,'Unlink this device').click(); await expect.poll(()=>syncStore(pageT)).toBeNull(); await expect(button(pageT,'Sync across devices')).toBeVisible()
  expect(await plan(pageT)).toContain(QUOTA_CLOUD); await button(pageT,'Progress').click(); await expect(note(pageT)).toHaveValue(QUOTA_CLOUD+' k2')
  // A link received during editing stays pending, then confirms and connects after editing ends.
  const contextU=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextU.route('**/api/sync/*',route=>mock.handle(route,'U'))
  const pageU=await contextU.newPage(); pageU.setDefaultTimeout(8000); await pageU.clock.setFixedTime(NOW); pageU.on('pageerror',error=>errors.push(error.message))
  let dialogsU=0; pageU.on('dialog',dialog=>{ dialogsU++; void dialog.accept() })
  await pageU.goto(BASE+'/plan'); await pageU.locator('#qualification').waitFor(); await button(pageU,'Continue').click(); await button(pageU,'See my plan').click()
  await expect(pageU.getByText('Your university plan',{exact:true})).toBeVisible()
  let pullsU=0
  await pageU.route('**/api/sync/pull',async route=>{ if(++pullsU===1) await new Promise(resolve=>setTimeout(resolve,800)); await mock.handle(route,'U') })
  await pageU.goto('about:blank'); await pageU.goto(linkNew); await expect(pageU.getByText('Checking sync link...')).toBeVisible()
  await button(pageU,'Edit answers').click(); await expect(pageU.getByText('Finish editing before opening the sync link.')).toBeVisible()
  await expect.poll(()=>pageU.evaluate(()=>location.hash)).toBe(''); expect(await syncStore(pageU)).toBeNull(); expect(dialogsU).toBe(0)
  await button(pageU,'Back to my plan').click(); await expect.poll(()=>dialogsU).toBe(1)
  await expect(pageU.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>plan(pageU)).toContain(QUOTA_CLOUD)
  await expect.poll(()=>syncStore(pageU)).toContain(secretNew); await share(pageU); await expect(button(pageU,'Rotate sync link')).toBeVisible()
  await pageU.unroute('**/api/sync/pull')
  // A transient status failure keeps an incoming link pending until focus retries availability.
  const contextS=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  let statusHits=0
  await contextS.route('**/api/sync/*',route=>new URL(route.request().url()).pathname.endsWith('/status')&&++statusHits===1
    ? route.fulfill({status:503,contentType:'application/json',body:'{"error":"unavailable"}'}) : mock.handle(route,'S'))
  const pageS=await contextS.newPage(); pageS.setDefaultTimeout(8000); await pageS.clock.setFixedTime(NOW); pageS.on('pageerror',error=>errors.push(error.message)); pageS.on('dialog',dialog=>void dialog.accept())
  await pageS.goto(linkNew); await expect.poll(()=>pageS.evaluate(()=>location.hash)).toBe(''); await expect.poll(()=>statusHits).toBeGreaterThan(0)
  await expect(pageS.getByText(/Could not check sync availability/)).toBeVisible(); expect(statusHits).toBe(1); await expect(pageS.getByText('Sync is not enabled on this server.')).toHaveCount(0)
  await focus(pageS); await expect.poll(()=>mock.requests.some(request=>request.label==='S'&&request.endpoint==='pull')).toBe(true)
  await expect.poll(()=>plan(pageS)).toContain(QUOTA_CLOUD); await expect.poll(()=>syncStore(pageS)).toContain(secretNew)
  await expect(pageS.getByText('Your university plan',{exact:true})).toBeVisible(); await share(pageS)
  await expect(button(pageS,'Rotate sync link')).toBeVisible(); await expect(button(pageS,'Unlink this device')).toBeVisible()
  // A transient incoming-pull failure retains the link and retries on focus.
  const contextV=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  let pullHits=0
  await contextV.route('**/api/sync/*',route=>new URL(route.request().url()).pathname.endsWith('/pull')&&++pullHits===1
    ? route.fulfill({status:503,contentType:'application/json',body:'{"error":"unavailable"}'}) : mock.handle(route,'V'))
  const pageV=await contextV.newPage(); pageV.setDefaultTimeout(8000); await pageV.clock.setFixedTime(NOW); pageV.on('pageerror',error=>errors.push(error.message)); pageV.on('dialog',dialog=>void dialog.accept())
  await pageV.goto(linkNew); await expect.poll(()=>pageV.evaluate(()=>location.hash)).toBe(''); await expect.poll(()=>pullHits).toBeGreaterThan(0)
  await expect(pageV.getByText('Could not reach sync right now. Try again shortly.')).toBeVisible()
  await expect(pageV.getByText(/no readable cloud plan|No cloud plan exists/i)).toHaveCount(0)
  expect(await syncStore(pageV)).toBeNull(); expect(await plan(pageV)).not.toContain(QUOTA_CLOUD)
  await focus(pageV); await expect.poll(()=>mock.requests.some(request=>request.label==='V'&&request.endpoint==='pull')).toBe(true)
  await expect.poll(()=>plan(pageV)).toContain(QUOTA_CLOUD); await expect.poll(()=>syncStore(pageV)).toContain(secretNew)
  await expect(pageV.getByText('Your university plan',{exact:true})).toBeVisible(); await contextV.unroute('**/api/sync/*')
  // Failed local plan writes keep the incoming link for a bounded retry.
  const contextW=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextW.route('**/api/sync/*',route=>mock.handle(route,'W'))
  const pageW=await contextW.newPage(); pageW.setDefaultTimeout(8000); await pageW.clock.setFixedTime(NOW); pageW.on('pageerror',error=>errors.push(error.message))
  let dialogsW=0; pageW.on('dialog',dialog=>{ dialogsW++; void dialog.accept() })
  await pageW.goto(BASE+'/plan'); await expect(pageW.locator('#qualification')).toBeVisible(); await expect.poll(()=>plan(pageW)).not.toBeNull()
  await failWrites(pageW,'ordinary.plan.v1')
  const wPulls=()=>mock.requests.filter(request=>request.label==='W'&&request.endpoint==='pull').length
  await pageW.evaluate(hash=>{location.hash=hash},new URL(linkNew).hash)
  await expect(pageW.getByText('Could not save the cloud plan locally. Your plan and link were kept; try again.')).toBeVisible()
  expect(wPulls()).toBe(1); expect(dialogsW).toBe(1); expect(await syncStore(pageW)).toBeNull()
  await focus(pageW); await expect.poll(wPulls).toBeGreaterThan(1); await expect.poll(()=>dialogsW).toBe(2)
  expect(wPulls()).toBe(2)
  // A #ord landing edit is marked pending and pushed instead of being swallowed as baseline.
  const pageO=await openAt(linkNew,'O'); await expect(pageO.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageO)).toContain(secretNew)
  await pageO.goto('about:blank'); await pageO.goto(BASE+'/plan#ord=2027-06-15'); await expect(pageO.locator('#ord')).toHaveValue('2027-06-15')
  const ordRev=await rev(), ordPushes=mock.requests.filter(request=>request.label==='O'&&request.endpoint==='push').length
  await button(pageO,'Continue').click(); await button(pageO,'Save and view plan').click()
  await expect.poll(()=>mock.requests.filter(request=>request.label==='O'&&request.endpoint==='push').length).toBeGreaterThan(ordPushes)
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(ordRev)
  expect(await plan(pageO)).toContain('2027-06-15')
  await expect(pageO.getByText(/Local saving failed|Another tab changed the plan|Local saving is paused/i)).toHaveCount(0)
  // Recovery Keep local after a suppressed conflict edit makes reverting to the old note pushable.
  const pageX=await openAt(linkNew,'X'); await expect(pageX.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageX)).toContain(secretNew)
  const metaX=JSON.parse(await syncStore(pageX))
  await pageX.evaluate(meta=>localStorage.setItem('ordinary.sync.v1',JSON.stringify({...meta,pending:true,recovery:true})),metaX)
  await pageX.reload(); await expect(pageX.getByRole('alert',{name:'Sync conflict'})).toBeVisible()
  await button(pageX,'Progress').click(); await expect(note(pageX)).toBeVisible()
  const baselineNote=await note(pageX).inputValue(), editedNote=baselineNote+' [conflict edit]'
  await note(pageX).fill(editedNote); await expect(note(pageX)).toHaveValue(editedNote); await expect.poll(()=>plan(pageX)).toContain(editedNote)
  await button(pageX,"Keep this device's plan").click(); await expect(pageX.getByRole('alert',{name:'Sync conflict'})).toBeHidden()
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(metaX.revision)
  const keepRevX=await rev(), pushesBeforeRevert=mock.requests.filter(request=>request.endpoint==='push').length
  await note(pageX).fill(baselineNote); await expect(note(pageX)).toHaveValue(baselineNote)
  await expect.poll(()=>mock.requests.filter(request=>request.endpoint==='push').length).toBeGreaterThan(pushesBeforeRevert)
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(keepRevX); await expect.poll(()=>plan(pageX)).toContain(baselineNote)
  // A lost push response that actually committed is adopted on retry instead of showing conflict.
  const pageY=await openAt(linkNew,'Y'); await expect(pageY.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageY)).toContain(secretNew)
  const yEdit=QUOTA_CLOUD+' [lost response edit]'
  let yIntercepted=0
  const yRoute=async route=>{
    yIntercepted++
    const raw=route.request().postData()||'', body=JSON.parse(raw), current=mock.rows.get(body.sync_id)
    mock.requests.push({label:'Y',method:'POST',endpoint:'push',url:route.request().url(),raw,body,headers:route.request().headers(),status:0})
    if(current&&current.revision===body.expected_revision) mock.rows.set(body.sync_id,{ciphertext:body.ciphertext,iv:body.iv,schema_version:body.schema_version,revision:current.revision+1,updated_at:new Date(Date.UTC(2026,11,23,5,0,0)).toISOString()})
    await route.abort()
  }
  await pageY.route('**/api/sync/push',yRoute); await edit(pageY,yEdit); await expect.poll(()=>yIntercepted).toBe(1)
  await expect(pageY.getByText(/Sync upload failed/)).toBeVisible(); const committedRow={...mock.rows.get(id)}
  await pageY.unroute('**/api/sync/push'); await focus(pageY)
  await expect(pageY.getByText('Synced.',{exact:true})).toBeVisible(); await expect(pageY.getByRole('alert',{name:'Sync conflict'})).toHaveCount(0)
  await expect.poll(async()=>JSON.parse(await syncStore(pageY)).revision).toBe(committedRow.revision); expect(mock.rows.get(id)).toEqual(committedRow)
  // Equal-revision confirmation records the cloud baseline so an exact undo stays local.
  const pageZ=await openAt(linkNew,'Z'); await expect(pageZ.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageZ)).toContain(secretNew)
  await pageZ.reload(); await expect(pageZ.getByText('Up to date.')).toBeVisible()
  const baselineZ=await plan(pageZ), revZ=await rev(), undoEdit=QUOTA_CLOUD+' [undo edit]'
  await edit(pageZ,undoEdit); await pageZ.getByRole('button',{name:/Undo: Edited personal notes/}).click()
  await expect.poll(()=>plan(pageZ)).toBe(baselineZ)
  const pullsZ=mock.requests.filter(request=>request.label==='Z'&&request.endpoint==='pull').length
  await focus(pageZ); await expect.poll(()=>mock.requests.filter(request=>request.label==='Z'&&request.endpoint==='pull').length).toBeGreaterThan(pullsZ)
  expect(mock.requests.filter(request=>request.label==='Z'&&request.endpoint==='push')).toHaveLength(0); expect(await rev()).toBe(revZ)
  await expect(pageZ.getByText(/malformed or mixes parameters|Encrypted sync is unavailable/i)).toHaveCount(0)
  // Creating a new link supersedes a retained incoming link waiting for focus retry.
  const contextN=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  let pullHitsN=0, dialogsN=0
  await contextN.route('**/api/sync/*',route=>new URL(route.request().url()).pathname.endsWith('/pull')&&++pullHitsN===1
    ? route.fulfill({status:503,contentType:'application/json',body:'{"error":"unavailable"}'}) : mock.handle(route,'N'))
  const pageN=await contextN.newPage(); pageN.setDefaultTimeout(8000); await pageN.clock.setFixedTime(NOW); pageN.on('pageerror',error=>errors.push(error.message))
  pageN.on('dialog',dialog=>{ dialogsN++; void dialog.accept() })
  await pageN.goto(BASE+'/plan'); await pageN.locator('#qualification').waitFor(); await button(pageN,'Continue').click(); await button(pageN,'See my plan').click()
  await expect(pageN.getByText('Your university plan',{exact:true})).toBeVisible()
  await pageN.goto('about:blank'); await pageN.goto(linkNew); await expect(pageN.getByText('Could not reach sync right now. Try again shortly.')).toBeVisible()
  expect(dialogsN).toBe(0); expect(await syncStore(pageN)).toBeNull()
  const mainId=id, mainRowN={...mock.rows.get(mainId)}, oldIds=new Set(mock.rows.keys())
  await share(pageN); await button(pageN,'Sync across devices').click(); await expect(pageN.getByText('Synced.',{exact:true})).toBeVisible()
  await expect.poll(()=>mock.rows.size).toBe(2)
  const newIdN=[...mock.rows.keys()].find(key=>!oldIds.has(key)), newSecretN=JSON.parse(await syncStore(pageN)).secret
  const newLinkN=BASE+'/plan#sync='+newSecretN; sensitive.push(newSecretN,newLinkN); assert.ok(newIdN); assert.notEqual(newSecretN,secretNew)
  expect(mock.rows.get(newIdN)?.revision).toBe(1); expect(dialogsN).toBe(0)
  await focus(pageN); await expect.poll(()=>mock.requests.some(request=>request.label==='N'&&request.endpoint==='pull'&&request.body?.sync_id===newIdN)).toBe(true)
  expect(mock.requests.filter(request=>request.label==='N'&&request.endpoint==='pull'&&request.body?.sync_id===mainId)).toHaveLength(0)
  expect(dialogsN).toBe(0); expect(mock.rows.get(mainId)).toEqual(mainRowN); expect(await syncStore(pageN)).toContain(newSecretN)
  await contextN.unroute('**/api/sync/*')
  // Malformed links and declined openings preserve a pending edit and let it upload.
  const contextL=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextL.route('**/api/sync/*',route=>mock.handle(route,'L'))
  const pageL=await contextL.newPage(); pageL.setDefaultTimeout(8000); await pageL.clock.setFixedTime(NOW); pageL.on('pageerror',error=>errors.push(error.message))
  let declineL=false, dialogsL=0; pageL.on('dialog',dialog=>{ dialogsL++; if(declineL) void dialog.dismiss(); else void dialog.accept() })
  await pageL.goto(linkNew); await expect(pageL.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageL)).toContain(secretNew)
  const malformedEdit=QUOTA_CLOUD+' [malformed pending]'; let revL=await rev(), pushesL=mock.requests.filter(request=>request.endpoint==='push').length
  await edit(pageL,malformedEdit); await pageL.evaluate(()=>{location.hash='#sync=!!'})
  await expect(pageL.getByText('That sync link is malformed or mixes parameters. Nothing was changed.')).toBeVisible()
  await expect.poll(()=>pageL.evaluate(()=>location.hash)).toBe('')
  await expect.poll(()=>mock.requests.filter(request=>request.endpoint==='push').length).toBeGreaterThan(pushesL)
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(revL)
  const declineEdit=QUOTA_CLOUD+' [decline pending]'; revL=await rev(); pushesL=mock.requests.filter(request=>request.endpoint==='push').length
  await edit(pageL,declineEdit); declineL=true; await pageL.evaluate(hash=>{location.hash=hash},new URL(newLinkN).hash)
  await expect.poll(()=>dialogsL).toBe(2); await expect.poll(()=>mock.requests.filter(request=>request.endpoint==='push').length).toBeGreaterThan(pushesL)
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(revL); await expect.poll(()=>pageL.evaluate(()=>location.hash)).toBe('')
  expect(await syncStore(pageL)).toContain(secretNew); expect(await syncStore(pageL)).not.toContain(newSecretN)
  // A refused rotation preserves the retained incoming link for retry.
  const contextP=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextP.route('**/api/sync/*',route=>mock.handle(route,'P'))
  const pageP=await contextP.newPage(); pageP.setDefaultTimeout(8000); await pageP.clock.setFixedTime(NOW); pageP.on('pageerror',error=>errors.push(error.message))
  let dialogsP=0; pageP.on('dialog',dialog=>{ dialogsP++; void dialog.accept() })
  await pageP.goto(linkNew); await expect(pageP.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageP)).toContain(secretNew)
  let pull503P=0
  const pullRouteP=async route=>{
    const body=route.request().postDataJSON()
    if(body.sync_id===newIdN&&pull503P===0){ pull503P++; await route.fulfill({status:503,contentType:'application/json',body:'{"error":"unavailable"}'}) }
    else await mock.handle(route,'P')
  }
  await pageP.route('**/api/sync/pull',pullRouteP)
  await pageP.evaluate(hash=>{location.hash=hash},new URL(newLinkN).hash); await expect(pageP.getByText('Could not reach sync right now. Try again shortly.')).toBeVisible()
  expect(pull503P).toBe(1); expect(dialogsP).toBe(1); expect(await syncStore(pageP)).toContain(secretNew)
  await failWrites(pageP,'ordinary.plan.v1'); await button(pageP,'Progress').click(); await expect(note(pageP)).toBeVisible(); await note(pageP).fill(QUOTA_CLOUD+' [blocked rotate]')
  await expect(pageP.getByText(/Local saving failed/)).toBeVisible(); await share(pageP); await button(pageP,'Rotate sync link').click()
  await expect(pageP.getByText('Finish editing before rotating the sync link.')).toBeVisible(); expect(await syncStore(pageP)).toContain(secretNew)
  const dialogsRefused=dialogsP
  await pageP.evaluate(()=>{ delete localStorage.setItem }); await button(pageP,'Progress').click(); await expect(note(pageP)).toBeVisible(); await note(pageP).fill(QUOTA_CLOUD+' [unblocked rotate]')
  await expect.poll(()=>plan(pageP)).toContain(QUOTA_CLOUD+' [unblocked rotate]'); await expect(pageP.getByText(/Local saving failed/)).toHaveCount(0)
  await focus(pageP); await expect.poll(()=>dialogsP).toBeGreaterThan(dialogsRefused); await expect.poll(()=>syncStore(pageP)).toContain(newSecretN)
  expect(mock.requests.some(request=>request.label==='P'&&request.endpoint==='pull'&&request.body?.sync_id===newIdN)).toBe(true)
  await pageP.unroute('**/api/sync/pull'); await contextP.unroute('**/api/sync/*')
  // A successful rotation supersedes the retained incoming link.
  const contextF=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'Asia/Singapore',reducedMotion:'reduce'})
  await contextF.route('**/api/sync/*',route=>mock.handle(route,'F'))
  const pageF=await contextF.newPage(); pageF.setDefaultTimeout(8000); await pageF.clock.setFixedTime(NOW); pageF.on('pageerror',error=>errors.push(error.message))
  let dialogsF=0; pageF.on('dialog',dialog=>{ dialogsF++; void dialog.accept() })
  await pageF.goto(linkNew); await expect(pageF.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageF)).toContain(secretNew)
  let pull503F=0
  const pullRouteF=async route=>{
    const body=route.request().postDataJSON()
    if(body.sync_id===newIdN&&pull503F===0){ pull503F++; await route.fulfill({status:503,contentType:'application/json',body:'{"error":"unavailable"}'}) }
    else await mock.handle(route,'F')
  }
  await pageF.route('**/api/sync/pull',pullRouteF)
  await pageF.evaluate(hash=>{location.hash=hash},new URL(newLinkN).hash); await expect(pageF.getByText('Could not reach sync right now. Try again shortly.')).toBeVisible()
  const fOldId=id, fOldSecret=secretNew, fRows=new Set(mock.rows.keys()); expect(dialogsF).toBe(1)
  await share(pageF); await button(pageF,'Rotate sync link').click()
  await expect.poll(()=>mock.rows.has(fOldId)).toBe(false); await expect.poll(()=>mock.rows.size).toBe(fRows.size)
  const newIdF=[...mock.rows.keys()].find(key=>!fRows.has(key)); assert.ok(newIdF); await expect.poll(async()=>JSON.parse(await syncStore(pageF)).secret).not.toBe(fOldSecret)
  id=newIdF; const fMeta=JSON.parse(await syncStore(pageF)); secretNew=fMeta.secret; linkNew=BASE+'/plan#sync='+secretNew; sensitive.push(secretNew,linkNew); assert.notEqual(secretNew,fOldSecret)
  const dialogsFBefore=dialogsF, fPulls=mock.requests.filter(request=>request.label==='F'&&request.endpoint==='pull').length
  await focus(pageF); await expect.poll(()=>mock.requests.filter(request=>request.label==='F'&&request.endpoint==='pull').length).toBeGreaterThan(fPulls)
  expect(dialogsF).toBe(dialogsFBefore); expect(mock.requests.filter(request=>request.label==='F'&&request.endpoint==='pull'&&request.body?.sync_id===newIdN)).toHaveLength(0)
  expect(mock.requests.some(request=>request.label==='F'&&request.endpoint==='pull'&&request.body?.sync_id===newIdF)).toBe(true)
  expect(await syncStore(pageF)).toContain(secretNew); expect(mock.rows.get(id)?.revision).toBe(1)
  await pageF.unroute('**/api/sync/pull'); await contextF.unroute('**/api/sync/*')
  // Reverting to cloud while a push is in flight keeps pending armed; a lost response ends in conflict.
  const pageG=await openAt(linkNew,'G'); await expect(pageG.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageG)).toContain(secretNew)
  await button(pageG,'Progress').click(); await expect(note(pageG)).toBeVisible()
  const baselinePlanG=await plan(pageG), baselineNoteG=await note(pageG).inputValue(), inflightEdit=QUOTA_CLOUD+' [inflight edit]'
  let heldG=0, releaseG=()=>{}
  const gateG=new Promise(resolve=>{releaseG=resolve})
  const pushRouteG=async route=>{
    heldG++
    const raw=route.request().postData()||'', body=JSON.parse(raw), current=mock.rows.get(body.sync_id)
    mock.requests.push({label:'G',method:'POST',endpoint:'push',url:route.request().url(),raw,body,headers:route.request().headers(),status:0})
    if(current&&current.revision===body.expected_revision) mock.rows.set(body.sync_id,{ciphertext:body.ciphertext,iv:body.iv,schema_version:body.schema_version,revision:current.revision+1,updated_at:new Date(Date.UTC(2026,11,23,6,0,0)).toISOString()})
    await gateG
    await route.abort()
  }
  await pageG.route('**/api/sync/push',pushRouteG)
  await note(pageG).fill(inflightEdit); await expect(note(pageG)).toHaveValue(inflightEdit); await expect.poll(()=>plan(pageG)).toContain(inflightEdit)
  await focus(pageG); await expect.poll(()=>heldG).toBe(1)
  await pageG.getByRole('button',{name:/Undo: Edited personal notes/}).click(); await expect.poll(()=>plan(pageG)).toBe(baselinePlanG)
  releaseG(); await expect(pageG.getByText(/Sync upload failed/)).toBeVisible(); await pageG.unroute('**/api/sync/push')
  const conflictG=pageG.getByRole('alert',{name:'Sync conflict'}); await focus(pageG); await expect(conflictG).toBeVisible()
  const revBeforeKeepG=await rev(); await button(pageG,"Keep this device's plan").click(); await expect(conflictG).toBeHidden()
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(revBeforeKeepG); await expect(note(pageG)).toHaveValue(baselineNoteG)
  // A held push returning 409 while reverted shows conflict and preserves the revert.
  const pageH=await openAt(linkNew,'H'); await expect(pageH.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageH)).toContain(secretNew)
  await button(pageH,'Progress').click(); await expect(note(pageH)).toBeVisible()
  const baselinePlanH=await plan(pageH), baselineNoteH=await note(pageH).inputValue(), inflight409Edit=QUOTA_CLOUD+' [inflight 409 edit]'
  let heldH=0, releaseH=()=>{}
  const gateH=new Promise(resolve=>{releaseH=resolve})
  const pushRouteH=async route=>{
    heldH++
    const raw=route.request().postData()||'', body=JSON.parse(raw)
    mock.requests.push({label:'H',method:'POST',endpoint:'push',url:route.request().url(),raw,body,headers:route.request().headers(),status:409})
    await gateH
    await route.fulfill({status:409,contentType:'application/json',body:'{"error":"conflict"}'})
  }
  await pageH.route('**/api/sync/push',pushRouteH)
  await note(pageH).fill(inflight409Edit); await expect(note(pageH)).toHaveValue(inflight409Edit); await expect.poll(()=>plan(pageH)).toContain(inflight409Edit)
  await focus(pageH); await expect.poll(()=>heldH).toBe(1)
  await pageH.getByRole('button',{name:/Undo: Edited personal notes/}).click(); await expect.poll(()=>plan(pageH)).toBe(baselinePlanH)
  releaseH(); const conflictH=pageH.getByRole('alert',{name:'Sync conflict'}); await expect(conflictH).toBeVisible()
  await pageH.unroute('**/api/sync/push')
  const revBeforeKeepH=await rev(); await button(pageH,"Keep this device's plan").click(); await expect(conflictH).toBeHidden()
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(revBeforeKeepH); await expect(note(pageH)).toHaveValue(baselineNoteH)
  // Paused sync disables Rotate while Unlink remains available.
  const pageE=await openAt(linkNew,'E'); await expect(pageE.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageE)).toContain(secretNew)
  await button(pageE,'Progress').click(); await expect(note(pageE)).toBeVisible()
  const pausedEdit=QUOTA_CLOUD+' [paused rotate]'
  await failWrites(pageE,'ordinary.sync.v1'); await note(pageE).fill(pausedEdit); await expect.poll(()=>plan(pageE)).toContain(pausedEdit)
  await expect(pageE.getByText('Could not save sync settings locally. Sync paused to protect your data.')).toBeVisible()
  await share(pageE); await expect(button(pageE,'Rotate sync link')).toBeVisible(); await expect(button(pageE,'Rotate sync link')).toBeDisabled()
  await expect(button(pageE,'Unlink this device')).toBeEnabled(); await button(pageE,'Unlink this device').click()
  await expect.poll(()=>syncStore(pageE)).toBeNull(); await expect(button(pageE,'Sync across devices')).toBeVisible()
  expect(await plan(pageE)).toContain(pausedEdit); await button(pageE,'Progress').click(); await expect(note(pageE)).toHaveValue(pausedEdit)
  // Recovery Keep local establishes the pushed plan as baseline so the next edit uploads.
  const pageR=await openAt(linkNew,'R'); await expect(pageR.getByText('Your university plan',{exact:true})).toBeVisible(); await expect.poll(()=>syncStore(pageR)).toContain(secretNew)
  const metaR=JSON.parse(await syncStore(pageR))
  await pageR.evaluate(({invalidPlan,meta})=>{ localStorage.setItem('ordinary.plan.v1',invalidPlan); localStorage.setItem('ordinary.sync.v1',JSON.stringify({...meta,pending:true,recovery:true})) },{invalidPlan,meta:metaR})
  const rStatus=pageR.waitForResponse(response=>new URL(response.url()).pathname==='/api/sync/status')
  await pageR.reload(); await expect(pageR.getByRole('alert',{name:'Sync conflict'})).toBeVisible(); await rStatus
  await button(pageR,"Keep this device's plan").click(); await expect(pageR.getByRole('alert',{name:'Sync conflict'})).toBeHidden()
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(metaR.revision)
  const keepRev=await rev(), keepPushes=mock.requests.filter(request=>request.endpoint==='push').length
  await button(pageR,'Continue').click()
  await expect.poll(()=>mock.requests.filter(request=>request.endpoint==='push').length).toBeGreaterThan(keepPushes)
  await expect.poll(()=>mock.rows.get(id).revision).toBeGreaterThan(keepRev)
  // Deleting the cloud copy clears a recovery conflict without persisting recovery on the deleted record.
  await pageJ.evaluate(({invalidPlan,meta})=>{ localStorage.setItem('ordinary.plan.v1',invalidPlan); localStorage.setItem('ordinary.sync.v1',JSON.stringify({...meta,pending:true,recovery:true})) },{invalidPlan,meta:JSON.parse(await syncStore(pageJ))})
  const jStatus=pageJ.waitForResponse(response=>new URL(response.url()).pathname==='/api/sync/status')
  await pageJ.reload(); await expect(recoveryPrompt).toBeVisible(); await jStatus
  mock.rows.delete(pageJRowId); await focus(pageJ); await expect(recoveryPrompt).toBeHidden(); await expect(pageJ.getByText(/Cloud copy deleted/)).toBeVisible()
  expect(JSON.parse(await syncStore(pageJ)).recovery).toBeUndefined()
  await pageJ.reload(); await expect(recoveryPrompt).toHaveCount(0); await expect(pageJ.getByText(/Cloud copy deleted/)).toBeVisible()
  if(await button(pageJ,'Continue').isVisible().catch(()=>false)){ await button(pageJ,'Continue').click(); await button(pageJ,'See my plan').click() }
  await expect(pageJ.getByText('Your university plan',{exact:true})).toBeVisible(); await share(pageJ); await expect(button(pageJ,'Unlink this device')).toBeVisible()
  // Request privacy and encryption metadata.
  const pushes=mock.requests.filter(request=>request.endpoint==='push')
  for(const push of pushes){
    expect(push.body.schema_version).toBe(1)
    expect(Number.isInteger(push.body.expected_revision)&&push.body.ciphertext.length>0&&push.body.iv.length>0).toBe(true)
  }
  expect(new Set(pushes.map(push=>push.body.iv)).size).toBe(pushes.length)
  const privateValues=[secretA,secretNew,linkA,linkNew,INITIAL,A_EDIT,B_EDIT,OFFLINE,CLOUD,A_LOAD,A_KEEP,B_STALE,AFTER_UNLINK,STALE_TAB,QUOTA_CLOUD,INCOMING_PREV,'2027-06-15',editedNote,yEdit,undoEdit,malformedEdit,declineEdit,inflightEdit,inflight409Edit,pausedEdit]
  for(const request of mock.requests) for(const value of [...sensitive,...privateValues]) expect(request.url+'\n'+request.raw).not.toContain(value)
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
}

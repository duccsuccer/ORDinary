import {expect,it} from 'vitest'
import {z} from 'zod'
import {schoolsFor,qualifications} from './qualifications'
import {programmes} from './programmes'
import {buildOverview} from '../app/overview/engine'

const domains:Record<string,string>={NUS:'nus.edu.sg',NTU:'ntu.edu.sg',SMU:'smu.edu.sg',SIT:'singaporetech.edu.sg',SUSS:'suss.edu.sg',SUTD:'sutd.edu.sg'}
for(const route of qualifications){
const rows=schoolsFor(route)
it(route+' covers each local university once',()=>{
 expect(rows.map(u=>u.id).sort()).toEqual(Object.keys(domains).sort())
})
for(const u of rows) it(route+' '+u.id+' has traceable data for AY2027/28',()=>{
 expect(u.name).toBeTruthy()
 expect(u.close).toBeTruthy()
 expect(Boolean(u.resultsRelease)).toBe(!u.open)
 expect(u.facts.some(f=>/^NS\b/.test(f.label))).toBe(true)
 for (const s of u.sources){
  const url=new URL(s.url)
  expect(url.protocol).toBe('https:')
  expect(('.'+url.hostname).endsWith('.'+domains[u.id])).toBe(true)
  expect(s.title && s.evidence).toBeTruthy()
  z.iso.date().parse(s.checked)
  const age=Date.now()-Date.parse(s.checked+'T00:00:00+08:00')
  expect(age).toBeGreaterThanOrEqual(0)
  expect(age).toBeLessThan(120*86400000)
 }
 for(const item of [...u.docs,...u.facts])expect(u.sources[item.source]).toBeDefined()
 expect(u.docs.length).toBeGreaterThan(0)
 for(const date of [u.open,u.close,u.report])if(date)z.iso.date().parse(date)
 if(u.open||u.close)expect(u.sources[u.windowSource!]).toBeDefined()
 if(u.open&&u.close)expect(u.open<=u.close).toBe(true)
 if(u.close)expect(u.close.startsWith('2027-')).toBe(true)
 if(u.report){
  expect(u.sources[u.reportSource!]).toBeDefined()
  if(u.close)expect(u.close<u.report).toBe(true)
 }
})
}
it('only exports a deadline for conditional openings, keeping reporting milestones independent',()=>{
 const schools=schoolsFor('A-Level').filter(u=>u.resultsRelease)
 expect(schools.map(s=>s.id)).toEqual(['NTU','SUTD'])
 const model=buildOverview(schools,{today:'2027-03-18',ord:'2028-05-01',status:'Serving'})
 expect(model.events.filter(e=>e.start==='2027-03-19')).toHaveLength(2)
 expect(model.timeline.flatMap(y=>y.bars)).toEqual([])
 expect(model.timeline.flatMap(y=>y.milestones).filter(m=>m.kind==='report')).toHaveLength(1)
 expect(model.warnings.filter(w=>w.severity==='critical')).toHaveLength(2)
})
it('links programme examples and funding to the correct institution',()=>{
 expect(programmes.map(p=>p.id).sort()).toEqual(Object.keys(domains).sort())
 for(const p of programmes)for(const link of [p.url,p.fundingUrl]){
  const url=new URL(link)
  expect(url.protocol).toBe('https:')
  expect(('.'+url.hostname).endsWith('.'+domains[p.id])).toBe(true)
 }
})

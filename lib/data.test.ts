import {expect,it} from 'vitest'
import {z} from 'zod'
import {a} from './a'
import {b} from './b'

const domains:Record<string,string>={NUS:'nus.edu.sg',NTU:'ntu.edu.sg',SMU:'smu.edu.sg',SIT:'singaporetech.edu.sg',SUSS:'suss.edu.sg',SUTD:'sutd.edu.sg'}
const rows=[...a,...b]
it('covers each local university once',()=>{
 expect(rows.map(u=>u.id).sort()).toEqual(Object.keys(domains).sort())
})
for(const u of rows) it(u.id+' has traceable local diploma data for AY2027/28',()=>{
 expect(u.name).toBeTruthy()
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

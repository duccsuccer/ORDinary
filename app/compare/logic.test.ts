import { expect,it } from 'vitest'
import { a } from '../../lib/a'
import { b } from '../../lib/b'
import { buildWindowAxis, windowGeometry, groupTopics, feeFacts } from './logic'

it('keeps every fact when comparing schools',()=>{
 for(const school of [...a,...b]){
  const visible=[...feeFacts(school),...groupTopics(school,b[0]).flatMap(g=>g.left)]
  expect(visible.length).toBe(school.facts.length)
  expect(new Set(visible)).toEqual(new Set(school.facts))
 }
})
it('shows both boundary days even for a one-day window',()=>{
 const axis=buildWindowAxis([{...a[0],open:'2028-02-01',close:'2028-02-29'}])
 expect(windowGeometry('2028-02-01','2028-02-29',axis)?.width).toBe(100)
 const last=windowGeometry('2028-02-29','2028-02-29',axis)!
 expect(last.days).toBe(1)
 expect(last.width).toBeCloseTo(100/29)
 expect(last.left+last.width).toBeCloseTo(100)
 expect(windowGeometry(undefined,undefined,axis)).toBeNull()
})

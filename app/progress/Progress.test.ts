import {it,expect} from 'vitest'
import { progressSchema } from './Progress'
import {a} from '../../lib/a'
import {b} from '../../lib/b'

it('restores progress for every document and defaults missing fields',()=>{
 expect(progressSchema.parse({})).toEqual({unis:{},checklist:{}})
 const checklist=Object.fromEntries([...a,...b].flatMap(u=>u.docs.map(d=>[d.task,{done:true}])))
 const saved=progressSchema.parse({unis:{NUS:{status:'Reserved'}},checklist})
 expect(saved.unis.NUS.status).toBe('Reserved')
 expect(saved.checklist).toMatchObject(checklist)
})
it('rejects corrupt status and invalid task dates',()=>{
 expect(progressSchema.safeParse({unis:{SIT:{status:'auto-admitted'}}}).success).toBe(false)
 expect(progressSchema.safeParse({unis:{SIT:{custom:[{id:'t',label:'Call',due:'2027-02-29'}]}}}).success).toBe(false)
})

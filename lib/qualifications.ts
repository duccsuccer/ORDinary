import { universities } from './data'
import { routesA } from './routesA'
import { routesB } from './routesB'
import type { Uni } from './types'

export const qualifications = ['Polytechnic Diploma','A-Level','IB'] as const
export type Route = typeof qualifications[number]

// Only institution-wide NS rules and reporting milestones cross qualification boundaries.
function attachPolicy(route:Uni, base:Uni):Uni {
  const sources = [...route.sources]
  function cite(index:number){
    const source = base.sources[index]
    const existing = sources.findIndex(s=>s.url===source.url && s.evidence===source.evidence)
    if(existing>=0)return existing
    return sources.push(source)-1
  }
  const facts = base.facts.filter(f=>/^NS\b/.test(f.label)).map(f=>({...f,source: cite(f.source)}))
  const report = base.report && base.reportSource!==undefined ?
    {report:base.report,reportSource:cite(base.reportSource)}:{}
  return {...route,...report,sources,facts:[...route.facts,...facts]}
}

export function schoolsFor(qualification:string):Uni[]{
  if(qualification==='Polytechnic Diploma')return universities
  const rows = qualification==='A-Level'||qualification==='IB' ?
    [...routesA[qualification],...routesB[qualification]] : []
  return universities.map(base=>{
    const row=rows.find(item=>item.id===base.id)
    return attachPolicy(row??{id:base.id,name:base.name,sources:[],facts:[],docs:[]},base)
  })
}

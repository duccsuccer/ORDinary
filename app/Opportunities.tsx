import { programmes } from '../lib/programmes'
import type { Uni } from '../lib/types'

export default function Opportunities({schools, fundingFirst=false}:{schools:Uni[];fundingFirst?:boolean}){
 return <section className="opportunities" id="opportunities">
  <h2>Programmes & funding</h2>
  <p>One programme example per university. Check the linked criteria for your qualification and intake.</p>
  {schools.map(school=>{
    const p=programmes.find(item=>item.id===school.id)
    if(!p)return null
    const aid=school.facts.filter(f=>/financial aid|scholarship/i.test(f.label))
    return <details key={school.id} open={fundingFirst||schools.length===1}>
      <summary>{school.id} · {p.programme}</summary>
      <div>
       <article><h3>Selection</h3><p>{p.requirement}</p><a href={p.url} target="_blank" rel="noreferrer">Programme requirements ↗</a></article>
       <article><h3>Funding</h3><p>{p.funding}</p><a href={p.fundingUrl} target="_blank" rel="noreferrer">Scholarship criteria ↗</a>
       {aid.map(f=><p key={f.label}><a href={school.sources[f.source].url} target="_blank" rel="noreferrer">{f.label} ↗</a> {f.text}</p>)}</article>
      </div>
      <small>Checked {p.checked}</small>
    </details>
  })}
 </section>
}

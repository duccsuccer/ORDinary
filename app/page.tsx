'use client'

import {useRouter} from 'next/navigation'
import Link from './AdaptiveLink'
import {ArrowRight, ArrowUpRight, LockKeyhole, Plus} from 'lucide-react'
import {useState} from 'react'
import {formatDisplayDate} from '../lib/dates'
import DateField from './DateField'
import Atlas from './Atlas'
import './home.css'

const questions = [
  ['Can I start without an ORD date?', 'Yes. Leave the date blank to start a checklist and compare universities. Add your ORD later to check for conflicts.'],
  ['How are dates checked?', 'We check official university pages for diploma, Singapore A-Level and IB applicants. Unconfirmed dates stay out of deadline calculations. Check the sources before submitting.'],
  ['Who can see my plan?', 'Anyone using this browser profile can see your plan. Read-only shortlist links share only your selected universities; anyone with an optional Private Sync Link can read and edit your full plan. Private backups can contain personal details.'],
  ['Is this an official service?', 'ORDinary is independent. Only your university can confirm eligibility, reservation and reporting requirements.']
]

export default function Home(){
  const router=useRouter()
  const [ord,setOrd]=useState('')
  const valid=ord.length===10&&ord>='2000-01-01'&&ord<='2100-12-31'
  const late=valid&&ord>='2028-01-01'
  const stops=[
    ['Apply during NS','Check when applications open and gather the documents each university needs.'],
    [valid?'ORD · '+formatDisplayDate(ord):'Complete NS',late?'Ask about reserving a place before accepting a 2027 offer.':'Check whether your ORD falls before your university’s reporting date.'],
    [late?'Check a later intake':'Start university',late?'A 2027 start conflicts with your ORD. Confirm a later start with admissions.':'Confirm your place and complete your enrolment checklist.']
  ] as const

  return <main className="home">
    <section className="hero">
      <div className="heroCopy">
        <h1>From enlistment<br/>to enrolment</h1>
        <p>Compare Singapore universities and track application deadlines around your National Service dates.</p>
        <form action="/plan" onSubmit={e=>{e.preventDefault();router.push('/plan'+(valid?'#ord='+ord:''))}}>
          <label htmlFor="ord">Your ORD date <span>(optional)</span></label>
          <div className="start">
            <DateField id="ord" value={ord} onChange={setOrd}/>
            <button>Build my plan <ArrowRight size={16}/></button>
          </div>
          <small><LockKeyhole size={16}/> Saved in this browser · No account needed</small>
        </form>
      </div>
      <div className="art" data-planned={valid}><Atlas ord={valid ? formatDisplayDate(ord) : undefined}/></div>
    </section>
    <section id="journey">
      <div className="journeyTitle"><h2>Your route to university</h2><span>AY2027/28</span></div>
      <div className="route" aria-live="polite">
        {stops.map(([title,body],i)=><article key={title}>
          <span className="stop" aria-hidden>{i+1}</span>
          <h3>{title}</h3><p>{body}</p>
        </article>)}
      </div>
      <div className="universities">
        <Link href="/compare">Compare universities <ArrowRight size={16}/></Link>
        {['NUS','NTU','SMU','SIT','SUTD','SUSS'].map(id=><Link key={id} href={'/sources#uni-'+id}>{id} <ArrowUpRight size={16}/></Link>)}
      </div>
    </section>
    <section id="privacy"><div><h2>Before you apply</h2><Link href="/sources">Check official sources <ArrowUpRight size={16}/></Link></div>
      <div>{questions.map(([q,a])=><details key={q}><summary>{q}<Plus size={16}/></summary><p>{a}</p></details>)}</div>
    </section>
  </main>
}

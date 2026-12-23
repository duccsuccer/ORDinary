'use client'
import {useRouter} from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import {ArrowRight,LockKeyhole,Flag,GraduationCap,ClipboardList,CalendarDays} from 'lucide-react'
import {useState} from 'react'

export default function Home(){
 const router=useRouter()
 const [ord,setOrd]=useState('')
 const valid=ord>='2000-01-01'&&ord<='2100-12-31'
 const late=valid&&ord>='2028-01-01'
 return <main className="home">
 <section className="hero"><div>
 <div className="kicker"><span/> Singapore · NS university planner</div>
 <h1>From enlistment<br/><em>to enrolment.</em></h1>
 <p>Find out when to apply, what to prepare and how your ORD fits into university admissions.</p>
 <form action="/plan" onSubmit={e=>{e.preventDefault();router.push('/plan'+(valid?'#ord='+ord:''))}}>
 <label htmlFor="ord">Your ORD date <span>(optional)</span></label>
 <div className="start"><div><CalendarDays size={19}/><input type="date" id="ord" min="2000-01-01" max="2100-12-31" value={ord} onChange={e=>setOrd(e.target.value)}/></div>
 <button>Build my plan <ArrowRight size={19}/></button></div>
 <small><LockKeyhole size={14}/> No sign-up. Your plan stays on this device.</small></form>
 </div>
 <div className="art"><Image src="/campus.webp" alt="A serviceman looking across a winding path towards a Singapore campus" fill loading="eager" fetchPriority="high" sizes="(max-width: 600px) 86vw, (max-width: 800px) 500px, (max-width: 1300px) 40vw, 516px"/>
 <svg className="seal" viewBox="0 0 120 120" aria-hidden><circle cx="60" cy="60" r="59" fill="#d3f48e"/><circle cx="60" cy="60" r="38" fill="none" stroke="currentColor"/><defs><path id="rim" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs><text><textPath href="#rim" textLength="274">NATIONAL SERVICE ✳ UNIVERSITY ✳ </textPath></text><path fill="currentColor" d="m60 27 6 27 27 6-27 6-6 27-6-27-27-6 27-6z"/><circle cx="60" cy="60" r="4" fill="#d3f48e"/></svg>
 </div></section>
 <section id="journey"><div className="journeyTitle"><h2>Your route to university</h2><span>Diploma · A-Level · IB · AY2027/28</span></div>
 <div className="route" aria-live="polite">{([
 [ClipboardList,'Apply during NS','Check each application window. You may need to apply before ORD.'],
 [Flag,valid?'ORD · '+new Date(ord+'T00:00:00').toLocaleDateString('en-GB',{dateStyle:'medium'}):'Complete NS',late?'Ask about reserving a place before accepting a 2027 offer.':'Compare your ORD with the required reporting date.'],
 [GraduationCap,late?'Check a later intake':'Start university',late?'A 2027 start conflicts with your ORD. Confirm a later start with admissions.':'Confirm your place and any enrolment steps with your university.']
 ] as const).map(([Icon,title,body])=><article key={title}><div><Icon size={22}/></div><h3>{title}</h3><p>{body}</p></article>)}</div>
 <Link href="/compare">Compare NUS, NTU, SMU, SIT, SUTD and SUSS <ArrowRight size={18}/></Link></section>
 <section id="privacy"><h2>Before you apply</h2>
 {[
 ['Can I use this if I don’t know my ORD?','Yes. Leave the date blank to start a checklist and compare universities. Add your ORD later to check for conflicts.'],
 ['How are dates checked?','We read official university pages for diploma, Singapore A-Level and IB applicants. Unconfirmed dates stay out of deadline calculations. Check the sources before submitting.'],
 ['Who can see my plan?','Plans are saved in this browser. Anyone using this browser profile can see them. Shared links include only selected universities. Private backups can contain personal details.'],
 ['Is this an official service?','ORDinary is independent. Only your university can confirm eligibility, reservation and reporting requirements.']
 ].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section></main>
}

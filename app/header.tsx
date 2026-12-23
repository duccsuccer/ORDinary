'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {Moon,Sun,ArrowUpRight,Menu} from 'lucide-react'
export default function Header(){
 const [dark,setDark]=useState(false)
 function apply(d:boolean){
  document.documentElement.dataset.theme=d?'dark':'light'
  setDark(d)
 }
 useEffect(()=>{const id=requestAnimationFrame(()=>{try{apply(localStorage.getItem('ord-theme')==='dark')}catch{}});return ()=>cancelAnimationFrame(id)},[])
 return <header className="mast"><Link href="/" className="brand"><svg aria-hidden width="36" height="36" viewBox="0 0 40 40"><path d="M4 25 20 13l16 12M4 34l16-12 16 12" stroke="currentColor" fill="none" strokeWidth="4"/><circle cx="20" cy="6" r="4" fill="#ed8d46"/></svg>ORDinary</Link>
 <nav><Link href="/#journey">How it works</Link><Link prefetch={false} href="/compare">Compare universities</Link><Link prefetch={false} href="/sources">Sources</Link></nav>
 <button className="theme" aria-label="Dark mode" aria-pressed={dark} onClick={()=>{apply(!dark);try{localStorage.setItem('ord-theme',dark?'light':'dark')}catch{}}}>{dark?<Sun/>:<Moon/>}</button>
 <details className="mobileMenu" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open=false}} onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus()}}}>
 <summary aria-label="Navigation"><Menu size={21}/></summary>
 <div onClick={event=>{const menu=event.currentTarget.closest('details');if(menu)menu.open=false}}>
 <Link href="/#journey">How it works</Link><Link prefetch={false} href="/compare">Compare universities</Link><Link prefetch={false} href="/sources">Sources & updates</Link><Link href="/#privacy">Privacy</Link>
 </div></details>
 <Link className="navPlan" href="/plan">My plan <ArrowUpRight size={17}/></Link></header>
}

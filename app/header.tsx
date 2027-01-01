'use client'

import {useEffect, useRef, useState} from 'react'
import Link from './AdaptiveLink'
import {usePathname} from 'next/navigation'
import {ArrowRight, ArrowUpRight, BookOpen, ChevronDown, CircleHelp, GitCompareArrows, GraduationCap, House, ListChecks, Menu, Moon, Search, Sun, X} from 'lucide-react'

const pages = [
  ['Home','/',House], ['How it works','/#journey',ListChecks],
  ['Compare universities','/compare',GitCompareArrows], ['Sources','/sources',BookOpen],
  ['FAQ & privacy','/#privacy',CircleHelp], ['My plan','/plan',ArrowUpRight],
] as const
const schools = ['NUS','NTU','SMU','SIT','SUTD','SUSS']
const destinations = [...pages, ...schools.map(id=>[id+' admissions sources','/sources#uni-'+id,GraduationCap] as const)]

function QuickSearch(){
  const dialog=useRef<HTMLDialogElement>(null)
  const [query,setQuery]=useState('')
  const matches=destinations.filter(([name])=>name.toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(()=>{
    function open(e:KeyboardEvent){
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k'){
        e.preventDefault()
        dialog.current?.showModal()
      }
    }
    document.addEventListener('keydown',open)
    return ()=>document.removeEventListener('keydown',open)
  },[])
  return <>
    <button className="searchButton" aria-label="Search site" aria-keyshortcuts="Control+k Meta+k" onClick={()=>dialog.current?.showModal()}><Search size={16}/><span>Search</span><kbd>Ctrl K</kbd></button>
    <dialog aria-label="Search site" className="searchPanel" ref={dialog} onClose={()=>setQuery('')}
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}
      onKeyDown={e=>{
        const items=Array.from(e.currentTarget.querySelectorAll('input,a')) as HTMLElement[]
        const i=items.indexOf(document.activeElement as HTMLElement)
        if(e.key==='Enter'&&i===0){e.preventDefault();items[1]?.click()}
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault()
          items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()
        }
      }}>
      <div><Search size={16}/><input aria-label="Search pages and universities" placeholder="Search pages and universities" value={query} onChange={e=>setQuery(e.target.value)}/><button aria-label="Close" onClick={()=>dialog.current?.close()}><X size={16}/></button></div>
      <nav aria-label="Search results">
        {matches.map(([name,href,Icon])=><Link key={href} href={href} onClick={()=>dialog.current?.close()}><Icon size={16}/>{name}<ArrowRight size={16}/></Link>)}
        {!matches.length && <p role="status">No matches. Try “plan” or a university like NUS.</p>}
      </nav>
    </dialog>
  </>
}

export default function Header(){
  const [dark,setDark]=useState(true)
  const switchFrame=useRef(0)
  const path=usePathname()
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>setDark(document.documentElement.dataset.theme==='dark'))
    return ()=>cancelAnimationFrame(frame)
  },[])
  useEffect(()=>{
    function close(e:Event){
      const menu=document.querySelector<HTMLDetailsElement>('.mast details[open]')
      if(!menu || !(e.target instanceof Element))return
      if(e instanceof KeyboardEvent){
        if(e.key!=='Escape')return
        menu.querySelector('summary')?.focus()
      }else if(menu.contains(e.target) && !(e.type==='click' && e.target.closest('a')))return
      menu.open=false
    }
    document.addEventListener('click',close)
    document.addEventListener('focusin',close)
    document.addEventListener('keydown',close)
    return ()=>{
      document.removeEventListener('click',close)
      document.removeEventListener('focusin',close)
      document.removeEventListener('keydown',close)
    }
  },[])
  function theme(){
    const root=document.documentElement
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      root.classList.add('theme-switch')
      cancelAnimationFrame(switchFrame.current)
      switchFrame.current=requestAnimationFrame(()=>{
        switchFrame.current=requestAnimationFrame(()=>root.classList.remove('theme-switch'))
      })
    }
    root.dataset.theme=dark?'light':'dark'
    setDark(!dark)
    try{localStorage.setItem('ord-theme',dark?'light':'dark')}catch{}
  }
  return <header className="mast"><div className="mastInner">
    <Link href="/" className="brand"><svg aria-hidden width="33" height="34" viewBox="0 0 32 34" fill="currentColor"><path d="M1 19 16 10 31 19V26L16 17 1 26Z"/><path d="M1 9 16 0 31 9V16L16 7 1 16Z"/><path d="M1 29 16 20 31 29 25 33 16 27 7 33Z"/></svg>ORDinary</Link>
    <nav aria-label="Primary">
      <Link href="/" aria-current={path==='/'?'page':undefined}>Home</Link>
      <Link href="/#journey">How it works</Link>
      <Link href="/compare" aria-current={path==='/compare'?'page':undefined}>Universities</Link>
      <details className="resourceMenu"><summary className={path==='/sources'?'active':''}>Resources <ChevronDown size={16}/></summary>
        <div>{pages.slice(3,5).map(([name,href,Icon])=><Link key={href} href={href}><Icon size={16}/>{name}</Link>)}</div>
      </details>
    </nav>
    <QuickSearch/>
    <button className="theme" aria-label="Dark mode" aria-pressed={dark} onClick={theme}>{dark?<Sun size={16}/>:<Moon size={16}/>}</button>
    <details className="mobileMenu"><summary aria-label="Navigation"><Menu size={16}/></summary>
      <div>{pages.map(([name,href,Icon])=><Link key={href} href={href}><Icon size={16}/>{name}</Link>)}</div>
    </details>
    <Link className="navPlan" href="/plan">My plan <ArrowUpRight size={16}/></Link>
  </div></header>
}

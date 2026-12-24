'use client'

import {useEffect, useRef, type ReactNode} from 'react'

export default function SectionNav({children, className, label}:{
  children:ReactNode
  className:string
  label:string
}){
  const ref=useRef<HTMLElement>(null)
  useEffect(()=>{
    const nav=ref.current!
    const links=Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
    const sections=links.map(link=>document.getElementById(link.hash.slice(1)))
    let frame=0
    function update(){
      frame=0
      let index=0
      sections.forEach((section,i)=>{
        if(section && section.getBoundingClientRect().top<=Math.max(120,innerHeight*.18))index=i
      })
      if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)index=links.length-1
      const current=links[index]
      if(!current || current.hasAttribute('aria-current'))return
      links.forEach(link=>link.removeAttribute('aria-current'))
      current.setAttribute('aria-current','location')
      const list=nav.querySelector('ul')
      if(list && list.scrollWidth>list.clientWidth){
        list.scrollTo({left:current.offsetLeft-list.offsetLeft-12,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      }
    }
    function queue(){
      if(!frame)frame=requestAnimationFrame(update)
    }
    queue()
    window.addEventListener('scroll',queue)
    window.addEventListener('resize',queue)
    return ()=>{
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll',queue)
      window.removeEventListener('resize',queue)
    }
  },[])
  return <nav className={className} aria-label={label} ref={ref}>{children}</nav>
}

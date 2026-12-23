'use client'

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, formatDisplayDate, MONTH_NAMES, shiftMonthsIso, singaporeToday } from '../lib/dates'

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  min?: string
  max?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

const weekday = (day: string) => (new Date(day).getUTCDay()+6)%7

export default function DateField({value, onChange, ...attributes}: Props) {
  const first = attributes.min ?? '2000-01-01'
  const last = attributes.max ?? '2100-12-31'
  const clamp = (day:string) => day < first ? first : day > last ? last : day
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const moveFocus = useRef(false)
  const [cursor, setCursor] = useState(first)
  const [today, setToday] = useState('')
  const [open, setOpen] = useState(false)
  const month = cursor.slice(0,7)
  const start = month+'-01'
  const year = Number(cursor.slice(0,4))
  const yearStart = Math.max(Number(first.slice(0,4)), Math.min(year-50, Number(last.slice(0,4))-100))
  const yearEnd = yearStart+100
  const index = Number(cursor.slice(5,7))-1
  const title = MONTH_NAMES[index]+' '+year

  useLayoutEffect(()=>{
    if(!open || !panel.current || !input.current) return
    const popup=panel.current, field=input.current
    function position(){
      const rect=field.getBoundingClientRect()
      const height=popup.offsetHeight
      const top=rect.bottom+height+18<=innerHeight ? rect.bottom+8 : rect.top-height-8
      popup.style.left=Math.max(10,Math.min(rect.left,innerWidth-popup.offsetWidth-10))+'px'
      popup.style.top=Math.max(10,top<10?innerHeight-height-10:top)+'px'
    }
    position()
    window.addEventListener('resize',position)
    window.addEventListener('scroll',position,true)
    return ()=>{
      window.removeEventListener('resize',position)
      window.removeEventListener('scroll',position,true)
    }
  },[open])

  useLayoutEffect(()=>{
    if(open && moveFocus.current){
      moveFocus.current=false
      panel.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({preventScroll:true})
    }
  },[cursor,open])
  function focusDay(day: string) {
    moveFocus.current=true
    setCursor(clamp(day))
  }
  function toggle() {
    const popup = panel.current
    if (!popup || !input.current || attributes.disabled) return
    if (popup.matches(':popover-open')) return popup.hidePopover()
    const now = singaporeToday()
    setToday(now)
    setOpen(true)
    popup.showPopover()
    focusDay(value || now)
  }
  function close(){
    panel.current?.hidePopover()
    input.current?.focus({preventScroll:true})
  }
  function pick(day: string) {
    close()
    onChange(day)
  }
  function navigate(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const steps: Record<string,number> = {ArrowUp:-7, ArrowDown:7, ArrowLeft:-1, ArrowRight:1, Home:-weekday(day), End:6-weekday(day)}
    if (Object.hasOwn(steps,event.key)) focusDay(addDays(day, steps[event.key]))
    else if (event.key==='PageUp' || event.key==='PageDown')
      focusDay(shiftMonthsIso(day, (event.shiftKey?12:1)*(event.key==='PageUp'?-1:1)) || day)
    else return
    event.preventDefault()
  }
  const shift = (n:number) => setCursor(clamp(shiftMonthsIso(cursor,n) || cursor))
  return <div className="dateField" onBlur={e=>{
    if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) panel.current?.hidePopover()
  }}>
    <div className="dateFace" aria-hidden>
      <CalendarDays size={16}/><span>{value ? formatDisplayDate(value) : 'Select date'}</span><ChevronDown size={16}/>
    </div>
    <input {...attributes} ref={input} type="date" min={first} max={last} value={value}
      onChange={e=>onChange(e.target.value)} onClick={e=>{e.preventDefault();toggle()}}
      title="Open calendar with Alt + Down Arrow" aria-haspopup="dialog" aria-controls={attributes.id+'-calendar'}
      onKeyDown={e=>{if(e.key===' ' || (e.key==='ArrowDown' && e.altKey)){e.preventDefault();toggle()}}}/>
    <div className="datePanel" role="dialog" aria-label="Choose date" id={attributes.id+'-calendar'}
      popover="auto" ref={panel} onToggle={e=>setOpen(e.currentTarget.matches(':popover-open'))}
      onMouseDown={e=>{if(e.target instanceof Element && e.target.closest('button'))e.preventDefault()}}
      onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close()}}}>
      {open && <>
      <div className="dateNav">
        <button type="button" aria-label="Previous month" disabled={month===first.slice(0,7)} onClick={()=>shift(-1)}><ChevronLeft size={16}/></button>
        <select aria-label="Month" value={index} onChange={e=>shift(Number(e.target.value)-index)}>
          {MONTH_NAMES.map((name,i)=><option key={name} value={i}>{name}</option>)}
        </select>
        <select aria-label="Year" value={year} onChange={e=>shift((Number(e.target.value)-year)*12)}>
          {Array.from({length:yearEnd-yearStart+1},(_,i)=><option key={yearStart+i}>{yearStart+i}</option>)}
        </select>
        <button type="button" aria-label="Next month" disabled={month===last.slice(0,7)} onClick={()=>shift(1)}><ChevronRight size={16}/></button>
      </div>
      <div className="dateDays" role="grid" aria-label={title} key={month}>
        <div role="row">{['Mo','Tu','We','Th','Fr','Sa','Su'].map(name=><span role="columnheader" key={name}>{name}</span>)}</div>
        {Array.from({length:6},(_,row)=><div role="row" key={row}>
          {Array.from({length:7},(_,col)=>{
            const day=addDays(start,row*7+col-weekday(start))
            return <button type="button" key={day} role="gridcell" aria-label={formatDisplayDate(day)}
              tabIndex={cursor===day?0:-1} aria-current={today===day?'date':undefined} aria-selected={day===value}
              data-outside={!day.startsWith(month)} disabled={clamp(day)!==day || day.length!==10}
              onKeyDown={e=>navigate(e,day)} onClick={()=>pick(day)}>{Number(day.slice(-2))}</button>
          })}
        </div>)}
      </div>
      <div className="dateFoot"><button type="button" onClick={()=>pick('')}>Clear</button>
        <button type="button" onClick={close}>Cancel</button>
        <button type="button" onClick={()=>pick(today)} disabled={clamp(today)!==today}>Today</button></div>
      </>}
    </div>
  </div>
}


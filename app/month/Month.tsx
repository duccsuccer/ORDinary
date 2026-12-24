'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Flag } from 'lucide-react'
import type { CalendarEvent } from '../../lib/export'
import {
  KIND_LABELS, WEEKDAYS, addDays, buildMonthGrid, describeDay, dotSummary, eventGroup, eventKind,
  eventsOnDay, filterEvents, formatDayLabel, formatRange, isValidIso, markWeek,
  monthLabel, monthOf, nextMilestone, normalizeEvents, shiftMonth, uniqueGroups,
  uniqueKinds, weekdayIndex, type EventKind,
} from './logic'
import css from './Month.module.css'

export type MonthProps = { events: CalendarEvent[]; today: string }

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

function Chips(props: { label: string; options: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className={css.filterGroup} role="group" aria-label={`Filter by ${props.label.toLowerCase()}`}>
      <span className={css.filterLabel}>{props.label}</span>
      {props.options.map((option) => (
        <button key={option.value} type="button" className={css.chip} aria-pressed={props.value === option.value}
          onClick={() => props.onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

export default function Month({ events, today }: MonthProps) {
  const allEvents = useMemo(() => normalizeEvents(events), [events])
  const validToday = isValidIso(today) ? today : null
  const anchor = validToday ?? allEvents[0]?.start ?? null
  const [view, setView] = useState(() => (anchor ? monthOf(anchor) : null))
  const [selected, setSelected] = useState<string | null>(anchor)
  const [cursor, setCursor] = useState<string | null>(anchor)
  const [group, setGroup] = useState('all')
  const [kind, setKind] = useState<EventKind | 'all'>('all')
  const gridRef = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)

  const groups = useMemo(() => uniqueGroups(allEvents), [allEvents])
  const kinds = useMemo(() => uniqueKinds(allEvents), [allEvents])
  const filtered = useMemo(() => filterEvents(allEvents, group, kind), [allEvents, group, kind])
  const weeks = useMemo(
    () => (view ? buildMonthGrid(view.year, view.month).map((dates) => markWeek(dates, filtered)) : []),
    [view, filtered],
  )
  const gridDates = useMemo(() => weeks.flatMap((week) => week.cells.map((cell) => cell.date)), [weeks])
  const selectedEvents = selected ? eventsOnDay(filtered, selected) : []
  const prefix = view ? `${String(view.year).padStart(4, '0')}-${String(view.month + 1).padStart(2, '0')}-` : ''
  const milestone = nextMilestone(filtered, selected ? addDays(selected, 1) : prefix + '01')
  const focusDate = cursor && gridDates.includes(cursor)
    ? cursor
    : (gridDates.find((date) => date.startsWith(prefix)) ?? gridDates[0] ?? null)

  useEffect(() => {
    if (!refocus.current || !focusDate) return
    refocus.current = false
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"]`)?.focus()
  }, [focusDate, view])

  function goTo(date: string) {
    if (!isValidIso(date)) return
    const next = monthOf(date)
    setView((previous) => (previous && previous.year === next.year && previous.month === next.month ? previous : next))
    setSelected(date)
    setCursor(date)
  }

  function stepMonth(delta: number) {
    if (!view) return
    const next = shiftMonth(view.year, view.month, delta)
    setView(next)
    setSelected(null)
    setCursor(`${String(next.year).padStart(4, '0')}-${String(next.month + 1).padStart(2, '0')}-01`)
  }

  function handleDayKey(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    let target: string | null = null
    if (Object.hasOwn(MOVES, event.key)) target = addDays(date, MOVES[event.key])
    else if (event.key === 'Home') target = addDays(date, -weekdayIndex(date))
    else if (event.key === 'End') target = addDays(date, 6 - weekdayIndex(date))
    if (!target) return
    event.preventDefault()
    refocus.current = true
    goTo(target)
  }

  if (!view) {
    return (
      <section className={css.month} aria-label="Monthly calendar">
        <p className={css.empty}>No verified dates are available in the calendar yet.</p>
      </section>
    )
  }

  const label = monthLabel(view.year, view.month)
  return (
    <section className={css.month} aria-label="Monthly calendar">
      <div className={css.toolbar}>
        <div className={css.monthNav} role="group" aria-label="Month selector">
          <button type="button" className={css.iconButton} aria-label="Previous month" onClick={() => stepMonth(-1)}>
            <ChevronLeft aria-hidden="true" size={16} />
          </button>
          <h3 className={css.monthLabel} aria-live="polite">{label}</h3>
          <button type="button" className={css.iconButton} aria-label="Next month" onClick={() => stepMonth(1)}>
            <ChevronRight aria-hidden="true" size={16} />
          </button>
        </div>
        <div className={css.jumps}>
          <button type="button" className={css.jumpButton} disabled={!validToday}
            onClick={() => validToday && goTo(validToday)}>
            <CalendarDays aria-hidden="true" size={16} /> Today
          </button>
          <button type="button" className={css.jumpButton} disabled={!milestone}
            onClick={() => milestone && goTo(milestone.date)}>
            <Flag aria-hidden="true" size={16} /> Next milestone
          </button>
        </div>
      </div>

      {groups.length > 1 || kinds.length > 1 ? (
        <div className={css.filters}>
          {groups.length > 1 ? (
            <Chips label="University" value={group} onChange={setGroup}
              options={['all', ...groups].map((item) => ({ value: item, label: item === 'all' ? 'All' : item }))} />
          ) : null}
          {kinds.length > 1 ? (
            <Chips label="Event type" value={kind} onChange={(value) => setKind(value as EventKind | 'all')}
              options={(['all', ...kinds] as const).map((item) => ({ value: item, label: item === 'all' ? 'All' : KIND_LABELS[item] }))} />
          ) : null}
        </div>
      ) : null}

      <div className={css.grid} role="grid" aria-label={label} ref={gridRef}>
        <div className={css.week} role="row">
          {WEEKDAYS.map((day) => <span key={day} role="columnheader" className={css.weekday}>{day}</span>)}
        </div>
        {weeks.map((week) => (
          <div key={week.dates[0]} className={css.week} role="row">
            {week.cells.map((cell) => {
              const dots = dotSummary(cell.dots)
              return (
                <button key={cell.date} type="button" role="gridcell" data-date={cell.date} className={css.cell}
                  data-outside={!cell.date.startsWith(prefix)} data-today={cell.date === validToday}
                  data-selected={cell.date === selected} aria-selected={cell.date === selected}
                  aria-current={cell.date === validToday ? 'date' : undefined}
                  aria-label={describeDay(cell.events, cell.date, validToday)}
                  tabIndex={cell.date === focusDate ? 0 : -1}
                  onClick={() => { setSelected(cell.date); setCursor(cell.date) }}
                  onKeyDown={(event) => handleDayKey(event, cell.date)}>
                  <span className={css.dayNum}>{Number(cell.date.slice(8, 10))}</span>
                  <span className={css.marks} style={{ '--lanes': week.lanes } as CSSProperties} aria-hidden="true">
                    {cell.segments.map((segment) => (
                      <span key={segment.event.id} className={css.seg} data-kind={eventKind(segment.event)}
                        data-start={segment.starts} data-end={segment.ends} style={{ gridRow: segment.lane + 1 }}>
                        {(segment.starts || cell.date===week.dates[0]) && <span>{eventGroup(segment.event)}</span>}
                      </span>
                    ))}
                    <span className={css.dots} style={{ gridRow: week.lanes + 1 }}>
                      {dots.shown.map((item) => <i key={item.id} className={css.dot} data-kind={eventKind(item)} />)}
                      {dots.rest > 0 ? <i className={css.more}>+{dots.rest}</i> : null}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <div className={css.details} key={selected} aria-live="polite">
        <p className={css.detailsHead}>
          <strong>{selected ? formatDayLabel(selected) : 'Selected day'}</strong>
          <span>{selected ? `${selectedEvents.length} event${selectedEvents.length === 1 ? '' : 's'}` : 'Choose a day'}</span>
        </p>
        {selected && selectedEvents.length > 0 ? (
          <ul className={css.list} tabIndex={0} aria-label="Events for selected date">
            {selectedEvents.map((item) => (
              <li key={item.id} className={css.item} data-kind={eventKind(item)}>
                <strong>{item.title}</strong>
                <span className={css.dates}>{formatRange(item.start, item.end)}</span>
                {item.url ? (
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    Official link <ExternalLink aria-hidden="true" size={16} />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={css.empty}>{selected ? 'No events on this day.' : 'Select a day to see its events.'}</p>
        )}
      </div>
    </section>
  )
}

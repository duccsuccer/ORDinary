'use client'

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Info,
  RefreshCw,
} from 'lucide-react'
import type { Uni } from '../../lib/types'
import { calendar, type CalendarEvent } from '../../lib/export'
import {
  buildOverview,
  defaultTimelineYear,
  formatDateRange,
  formatDisplayDate,
  getAllFacts,
  getEvidence,
  getNsFacts,
  isSafeHttpUrl,
  isValidIsoDate,
  shiftMonthsIso,
  simulateOrd,
  type EvidenceFact,
  type Recommendation,
  type Severity,
  type SimulationItem,
  type TimelineBar,
  type TimelineMarker,
  type Warning,
} from './engine'
import Opportunities from '../Opportunities'
import Month from '../month/Month'
import css from './Overview.module.css'

export type OverviewProps = {
  tracked: Record<string,{status:string}>
  fundingFirst?:boolean
  schools: Uni[]
  ord: string
  status: string
  today: string
}

const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critical',
  important: 'Important',
  advisory: 'Advisory',
  info: 'Info',
}

const WINDOW_LABELS: Record<Recommendation['window'], string> = {
  open: 'Open',
  upcoming: 'Upcoming',
  closed: 'Closed',
  unknown: 'Confirm dates',
}

const TIMELINE_STATE_LABELS: Record<TimelineBar['state'], string> = {
  open: 'Open now',
  upcoming: 'Upcoming',
  closed: 'Closed',
  unknown: 'Window not verified',
}

function slugId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'university'
}

function daysText(days: number): string {
  return `${days} day${days === 1 ? '' : 's'}`
}

function windowStatusText(rec: Recommendation): string {
  if (rec.window === 'open') {
    if (rec.daysToClose === 0) return 'Open · closes today'
    if (rec.daysToClose !== null && rec.daysToClose > 0) return `Open · closes in ${daysText(rec.daysToClose)}`
    return 'Open'
  }
  if (rec.window === 'upcoming') {
    if (rec.daysToOpen !== null && rec.daysToOpen > 0) return `Opens in ${daysText(rec.daysToOpen)}`
    return 'Upcoming'
  }
  if (rec.window === 'closed') return 'Closed'
  return 'Dates unpublished'
}

function daysToCloseText(rec: Recommendation): string {
  if (rec.daysToClose === null) return 'Date unavailable'
  if (rec.daysToClose === 0) return 'Closes today (inclusive)'
  if (rec.daysToClose > 0) return `${daysText(rec.daysToClose)} left (inclusive close)`
  return `Closed ${daysText(Math.abs(rec.daysToClose))} ago`
}

function gapText(gap: number | null): string {
  if (gap === null) return 'Reporting date not published'
  if (gap > 0) return `${daysText(gap)} between ORD and reporting`
  if (gap === 0) return 'ORD falls on reporting day'
  return `ORD is ${daysText(Math.abs(gap))} after reporting`
}

function relativeDaysText(days: number | null): string {
  if (days === null) return 'Date unavailable'
  if (days === 0) return 'Today'
  if (days > 0) return `In ${daysText(days)}`
  return `${daysText(Math.abs(days))} ago`
}

function markerKindLabel(kind: TimelineMarker['kind']): string {
  if (kind === 'deadline') return 'Deadline'
  if (kind === 'report') return 'Reporting date'
  return 'ORD'
}

function WarningGlyph({ severity }: { severity: Severity }) {
  if (severity === 'critical' || severity === 'important') {
    return <AlertTriangle aria-hidden="true" size={18} />
  }
  return <Info aria-hidden="true" size={18} />
}

function WarningItem({ warning }: { warning: Warning }) {
  return (
    <li className={css.warning} data-severity={warning.severity}>
      <span className={css.warningGlyph}>
        <WarningGlyph severity={warning.severity} />
      </span>
      <div className={css.warningBody}>
        <div className={css.warningHead}>
          <span className={css.severity}>{SEVERITY_LABELS[warning.severity]}</span>
          <h3>{warning.title}</h3>
        </div>
        <p>{warning.what}</p>
        <p>
          <strong>Why it matters:</strong> {warning.why}
        </p>
        <p>
          <strong>What to do:</strong> {warning.action}
        </p>
        <div className={css.warningFoot}>
          <span>
            <Clock aria-hidden="true" size={14} /> {warning.when}
          </span>
          {warning.url && isSafeHttpUrl(warning.url) ? (
            <a href={warning.url} target="_blank" rel="noopener noreferrer">
              Official source <ExternalLink aria-hidden="true" size={14} />
            </a>
          ) : null}
        </div>
      </div>
    </li>
  )
}

function FactLine({ fact }: { fact: EvidenceFact }) {
  return (
    <li>
      <strong>{fact.label}:</strong> {fact.text}{' '}
      {fact.url && isSafeHttpUrl(fact.url) ? (
        <a href={fact.url} target="_blank" rel="noopener noreferrer">
          Source <ExternalLink aria-hidden="true" size={12} />
        </a>
      ) : null}
    </li>
  )
}

function SimGap({ item }: { item: SimulationItem }) {
  const conflict = item.gapToReport !== null && item.gapToReport <= 0
  return (
    <p className={css.simGap} data-conflict={conflict ? 'true' : 'false'}>
      {conflict ? <AlertTriangle aria-hidden="true" size={14} /> : <Clock aria-hidden="true" size={14} />}
      {gapText(item.gapToReport)}
    </p>
  )
}

export default function Overview({ schools, ord, status, today, fundingFirst, tracked }: OverviewProps) {
  const schoolList = useMemo(
    () => (Array.isArray(schools) ? schools : []).filter((school): school is Uni => Boolean(school)),
    [schools],
  )

  const input = useMemo(() => ({ ord, status, today }), [ord, status, today])
  const model = useMemo(() => buildOverview(schoolList, input), [schoolList, input])

  const [pickedYear, setPickedYear] = useState<number | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [whatIf, setWhatIf] = useState<string>(() => (isValidIsoDate(ord) ? ord : ''))
  const [reminder, setReminder] = useState(false)
  const [excluded, setExcluded] = useState<Record<string, boolean>>({})
  const [exportStatus, setExportStatus] = useState<string | null>(null)

  const defaultYear = useMemo(() => defaultTimelineYear(model.timeline, model.today), [model.timeline, model.today])
  const timelineYear =
    model.timeline.find((entry) => entry.year === (pickedYear ?? defaultYear)) ??
    model.timeline.find((entry) => entry.year === defaultYear) ??
    model.timeline[0] ??
    null

  const todayYear = model.todayValid ? Number(model.today.slice(0, 4)) : null
  const todayYearExists = todayYear !== null && model.timeline.some((entry) => entry.year === todayYear)

  const selectedBar = selectedKey ? (timelineYear?.bars.find((bar) => bar.key === selectedKey) ?? null) : null
  const selectedMarker = selectedKey ? (timelineYear?.milestones.find((marker) => marker.key === selectedKey) ?? null) : null
  const selectedRec = selectedBar
    ? (model.recommendations.find((rec) => rec.schoolId === selectedBar.schoolId) ?? null)
    : null

  const simulation = useMemo(() => simulateOrd(schoolList, input, whatIf), [schoolList, input, whatIf])
  const presets = useMemo(() => {
    if (!isValidIsoDate(ord)) return []
    const options = [
      { label: '+6 months', value: shiftMonthsIso(ord, 6) },
      { label: '+1 year', value: shiftMonthsIso(ord, 12) },
    ]
    return options.filter((option): option is { label: string; value: string } => isValidIsoDate(option.value))
  }, [ord])

  const selectedEvents = useMemo(
    () => model.events.filter((event) => !excluded[event.id]),
    [model.events, excluded],
  )

  function jumpToToday() {
    if (todayYear === null) return
    setPickedYear(todayYear)
    setSelectedKey(null)
  }

  function toggleEvent(id: string) {
    setExcluded((previous) => ({ ...previous, [id]: !previous[id] }))
    setExportStatus(null)
  }

  function handleDownload() {
    if (selectedEvents.length === 0) return
    try {
      const ics = calendar(selectedEvents, reminder)
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'ordinary-admissions.ics'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setExportStatus(
        `Calendar file ready: ${selectedEvents.length} event${selectedEvents.length === 1 ? '' : 's'}${
          reminder ? ' with a 1-day reminder' : ''
        }. Download started.`,
      )
    } catch {
      setExportStatus('Could not build the calendar file in this browser. Try another browser or export a single event.')
    }
  }

  const outstanding=schoolList.filter(s=>['Interested','Preparing','Application started'].includes(tracked[s.id]?.status??'Interested'))
  const active=outstanding.length===schoolList.length?model:buildOverview(outstanding,input)
  const top=active.top
  const payments=schoolList.filter(s=>tracked[s.id]?.status==='Payment pending')

  return (
    <div className={css.overview}>

      {!model.todayValid ? (
        <p className={css.inlineError} role="alert">
          <AlertTriangle aria-hidden="true" size={16} /> Today’s date could not be read. Countdowns, open-window
          checks and deadlines are hidden until the page receives a valid ISO date.
        </p>
      ) : null}

      <section className={css.hero} aria-label="ORD countdown and next action">
        <div className={css.ordCard} data-phase={model.ordCountdown.phase}>
          <span className={css.micro}>ORD countdown</span>
          <p className={css.ordBig}>{model.ordCountdown.label}</p>
          <p className={css.ordDetail}>{model.ordCountdown.detail}</p>
          <div className={css.ordFoot}>
            <span className={css.ordStatus}>{status ? `Status: ${status}` : 'Status not set'}</span>
            <span className={css.ordFootNote}>
              {model.nsStatus === 'Serving'
                ? 'ORD date is checked against published reporting dates.'
                : model.nsStatus === 'Awaiting'
                  ? 'No ORD is assumed before enlistment.'
                  : model.nsStatus === 'Completed'
                    ? 'Recommendations use completed NS.'
                    : 'Use Serving, Awaiting or Completed.'}
            </span>
          </div>
        </div>

        <div className={css.actionCard}>
          <span className={css.micro}>Most important next action</span>
          {payments.length ? <>
            <h2>Check outstanding fees</h2>
            <p>{payments.map(s=>s.id).join(', ')} · You marked payment as pending. Check the fee deadline and payment receipt in each portal.</p>
            <a href="#universities">Review official requirements</a>
          </> : top ? (
            <>
              <p className={css.actionSchool}>{top.schoolId}</p>
              <h2>{top.label}</h2>
              <p className={css.actionReasoning}>{top.reasoning}</p>
              <p className={css.actionNext}>
                <ArrowRight aria-hidden="true" size={16} />
                <span>{top.nextAction}</span>
              </p>
              <div className={css.actionFoot}>
                <a className={css.actionLink} href={`#uni-${slugId(top.schoolId)}`}>
                  Open {top.schoolId} recommendation <ArrowRight aria-hidden="true" size={15} />
                </a>
              </div>
            </>
          ) : (
            <p className={css.emptyInline}>
              All selected applications have a recorded status. Review your progress and check your email for decisions and acceptance deadlines.
            </p>
          )}
          <div className={css.nextDeadline} data-empty={active.nextDeadline ? 'false' : 'true'}>
            <Clock aria-hidden="true" size={16} />
            {active.nextDeadline ? (
              <span>
                Next deadline: <strong>{active.nextDeadline.schoolId}</strong> closes{' '}
                {formatDisplayDate(active.nextDeadline.date)} —{' '}
                {active.nextDeadline.days === 0
                  ? 'today'
                  : active.nextDeadline.days !== null
                    ? `in ${daysText(active.nextDeadline.days)}`
                    : 'date unavailable'}
                .
              </span>
            ) : (
              <span>No upcoming application deadline is published in this plan.</span>
            )}
          </div>
        </div>
      </section>

      <nav className="plan-links" aria-label="Plan shortcuts">
        <a href="#timeline">Timeline</a><a href="#monthly">Calendar</a><a href="#universities">Actions</a><a href="#opportunities">Funding</a><a href="#simulator">What if?</a><a href="#calendar">Export</a>
      </nav>
      <section id="overview-warnings" className={css.section} aria-labelledby="warnings-heading">
        <div className={css.sectionHead}>

          <h2 id="warnings-heading">
            Warnings <span className={css.headCount}>{active.warnings.length}</span>
          </h2>
          <p>Uncertainty and deadline risks are stated in text, with the action to take.</p>
        </div>
        {active.warnings.length === 0 ? (
          <p className={css.calmState}>
            <CheckCircle2 aria-hidden="true" size={18} /> No active warnings for the dates recorded in this plan.
          </p>
        ) : (
          <ul className={css.warningList}>
            {active.warnings.map((warning) => (
              <WarningItem key={warning.id} warning={warning} />
            ))}
          </ul>
        )}
      </section>

      <section id="timeline" className={css.section} aria-labelledby="timeline-heading">
        <div className={css.sectionHead}>
          <span className={css.micro}>Multi-year chronology</span>
          <h2 id="timeline-heading">Timeline</h2>
          <p>
            Application windows are shown as duration bars, clipped by calendar year, with published deadlines,
            reporting dates and ORD as milestones. Select any bar or milestone for detail.
          </p>
        </div>

        {model.timeline.length === 0 || timelineYear === null ? (
          <p className={css.emptyInline}>No verified dates are available to draw a timeline yet.</p>
        ) : (
          <div className={css.timelinePanel}>
            <div className={css.timelineToolbar}>
              <div className={css.yearGroup} role="group" aria-label="Timeline year">
                {model.timeline.map((entry) => (
                  <button
                    key={entry.year}
                    type="button"
                    className={css.yearButton}
                    aria-pressed={timelineYear.year === entry.year}
                    onClick={() => {
                      setPickedYear(entry.year)
                      setSelectedKey(null)
                    }}
                  >
                    {entry.year}
                  </button>
                ))}
              </div>
              <button type="button" className={css.secondaryButton} onClick={jumpToToday} disabled={!todayYearExists}>
                <CalendarDays aria-hidden="true" size={15} /> Jump to today
              </button>
            </div>

            <div className={css.legend} aria-label="Timeline legend">
              <span>
                <i className={css.swatch} data-kind="open" /> Open now
              </span>
              <span>
                <i className={css.swatch} data-kind="upcoming" /> Upcoming
              </span>
              <span>
                <i className={css.swatch} data-kind="closed" /> Closed
              </span>
              <span>
                <i className={css.swatch} data-kind="today" /> Today
              </span>
            </div>

            <div className={css.timelineScroll}>
              <div className={css.timelineInner}>
                <div className={css.axisRow} aria-hidden="true">
                  <span className={css.axisLabel}>University</span>
                  <div className={css.axisTicks}>
                    <span>Jan</span>
                    <span>Apr</span>
                    <span>Jul</span>
                    <span>Oct</span>
                    <span>Dec</span>
                  </div>
                </div>

                {timelineYear.bars.length === 0 ? (
                  <p className={css.timelineEmpty}>No application windows fall in {timelineYear.year}.</p>
                ) : (
                  <div className={css.timelineRows}>
                    {timelineYear.bars.map((bar) => (
                      <button
                        key={bar.key}
                        type="button"
                        className={css.timelineRow}
                        aria-pressed={selectedKey === bar.key}
                        onClick={() => setSelectedKey(bar.key)}
                        aria-label={`${bar.schoolId} application window ${formatDateRange(bar.start, bar.end)}, ${
                          TIMELINE_STATE_LABELS[bar.state]
                        }`}
                      >
                        <span className={css.rowLabel}>
                          <strong>{bar.schoolId}</strong>
                          <span>
                            {bar.clippedStart ? `From ${formatDisplayDate(bar.start)}` : formatDisplayDate(bar.start)} –{' '}
                            {bar.clippedEnd ? `into ${formatDisplayDate(bar.end)}` : formatDisplayDate(bar.end)}
                          </span>
                        </span>
                        <span className={css.track}>
                          <span
                            className={css.bar}
                            data-state={bar.state}
                            data-selected={selectedKey === bar.key}
                            style={{
                              left: `${Math.min(99.5, Math.max(0, bar.left))}%`,
                              width: `${Math.max(0.6, Math.min(100 - bar.left, bar.width))}%`,
                            }}
                          />
                          {timelineYear.todayLeft !== null ? (
                            <span
                              className={css.todayLine}
                              style={{ left: `${Math.min(100, Math.max(0, timelineYear.todayLeft))}%` }}
                            />
                          ) : null}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {timelineYear.milestones.length > 0 ? (
                  <div className={css.milestones}>
                    <h3>Key dates in {timelineYear.year}</h3>
                    <div className={css.milestoneGrid}>
                      {timelineYear.milestones.map((marker) => (
                        <button
                          key={marker.key}
                          type="button"
                          className={css.milestone}
                          data-kind={marker.kind}
                          aria-pressed={selectedKey === marker.key}
                          onClick={() => setSelectedKey(marker.key)}
                        >
                          <span className={css.milestoneTop}>
                            <span className={css.milestoneDate}>{formatDisplayDate(marker.date)}</span>
                            <span className={css.milestoneKind}>{markerKindLabel(marker.kind)}</span>
                          </span>
                          <span className={css.milestoneLabel}>{marker.label}</span>
                          <span className={css.milestoneDays}>{relativeDaysText(marker.daysFromToday)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {selectedBar ? (
              <div className={css.timelineDetail} aria-live="polite">
                <div>
                  <span className={css.micro}>Selected application window</span>
                  <h3>
                    {selectedBar.schoolId} · {formatDateRange(selectedBar.start, selectedBar.end)}
                  </h3>
                  <p>
                    {TIMELINE_STATE_LABELS[selectedBar.state]}
                    {selectedBar.state === 'open' && selectedBar.schoolId
                      ? ' — closing dates are inclusive in Singapore.'
                      : '.'}
                  </p>
                  {selectedRec ? <p>{selectedRec.reasoning}</p> : null}
                </div>
                {selectedBar.url && isSafeHttpUrl(selectedBar.url) ? (
                  <a href={selectedBar.url} target="_blank" rel="noopener noreferrer">
                    Official source <ExternalLink aria-hidden="true" size={14} />
                  </a>
                ) : null}
              </div>
            ) : selectedMarker ? (
              <div className={css.timelineDetail} aria-live="polite">
                <div>
                  <span className={css.micro}>Selected {markerKindLabel(selectedMarker.kind)}</span>
                  <h3>
                    {selectedMarker.label} · {formatDisplayDate(selectedMarker.date)}
                  </h3>
                  <p>
                    {relativeDaysText(selectedMarker.daysFromToday)} from today’s Singapore date.
                    {selectedMarker.kind === 'deadline'
                      ? ' Deadlines are inclusive through this date.'
                      : selectedMarker.kind === 'report'
                        ? ' Published reporting date; check the official source for programme details.'
                        : ' Recorded ORD date from your NS status.'}
                  </p>
                </div>
                <button type="button" className={css.secondaryButton} onClick={() => setSelectedKey(null)}>
                  Clear selection
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section id="monthly" className={css.section}><h2>Monthly calendar</h2><Month events={model.events} today={today}/></section>
      <section id="universities" className={css.section} aria-labelledby="universities-heading">
        <div className={css.sectionHead}>
          <span className={css.micro}>University by university</span>
          <h2 id="universities-heading">Actions, evidence & NS facts</h2>
          <p>
            Each recommendation is based only on published dates and your recorded NS status. Unknown dates stay
            unknown instead of being inferred.
          </p>
        </div>

        {model.recommendations.length === 0 ? (
          <p className={css.emptyInline}>No universities are selected. Add destinations to see actions and evidence.</p>
        ) : (
          <div className={css.cardGrid}>
            {model.recommendations.map((rec, index) => {
              const school = schoolList[index]
              const schoolWarnings = active.warnings.filter((warning) => warning.schoolId === rec.schoolId)
              const evidence = school ? getEvidence(school) : []
              const allFacts = school ? getAllFacts(school) : []
              const nsFacts = school ? getNsFacts(school) : []
              const inlineNsFacts = nsFacts.slice(0, 2)
              const otherFacts = allFacts.filter(
                (fact) => !inlineNsFacts.some((nsFact) => nsFact.label === fact.label && nsFact.text === fact.text),
              )
              return (
                <article
                  key={`${rec.schoolId}-${index}`}
                  id={`uni-${slugId(rec.schoolId)}`}
                  className={css.card}
                  data-state={rec.state}
                >
                  <header className={css.cardHead}>
                    <div>
                      <span className={css.micro}>{rec.schoolName}</span>
                      <h3>{rec.schoolId}</h3>
                    </div>
                    <span className={css.windowBadge} data-window={rec.window}>
                      {windowStatusText(rec)}
                    </span>
                  </header>

                  <div className={css.recBlock}>
                    <h4>{tracked[rec.schoolId]?.status ?? rec.label}</h4>
                    <p>{rec.reasoning}</p>
                  </div>

                  <dl className={css.dateGrid}>
                    <div>
                      <dt>Application window</dt>
                      <dd>{formatDateRange(rec.open, rec.close)}</dd>
                    </div>
                    <div>
                      <dt>Days to close</dt>
                      <dd>{daysToCloseText(rec)}</dd>
                    </div>
                    <div>
                      <dt>Published reporting date</dt>
                      <dd>{rec.report ? formatDisplayDate(rec.report) : 'Not verified'}</dd>
                    </div>
                    <div>
                      <dt>ORD to reporting</dt>
                      <dd>{gapText(rec.gapToReport)}</dd>
                    </div>
                  </dl>

                  <p className={css.nextStep}>
                    <ArrowRight aria-hidden="true" size={16} />
                    <span>
                      <strong>Next step:</strong> {rec.nextAction}
                    </span>
                  </p>

                  {schoolWarnings.length > 0 ? (
                    <div className={css.cardWarnings}>
                      <span className={css.micro}>Warnings for {rec.schoolId}</span>
                      <ul>
                        {schoolWarnings.map((warning) => (
                          <li key={warning.id} data-severity={warning.severity}>
                            <span className={css.severity}>{SEVERITY_LABELS[warning.severity]}</span>{' '}
                            {warning.title}
                          </li>
                        ))}
                      </ul>
                      <a href="#overview-warnings">Review warning actions above</a>
                    </div>
                  ) : null}

                  <div className={css.nsNotes}>
                    <span className={css.micro}>NS & reporting facts</span>
                    {inlineNsFacts.length > 0 ? (
                      <ul>
                        {inlineNsFacts.map((fact) => (
                          <FactLine key={`${fact.label}-${fact.source}`} fact={fact} />
                        ))}
                      </ul>
                    ) : (
                      <p className={css.muted}>
                        No NS-specific fact is recorded for {rec.schoolId} in this data. Check the official sources
                        before assuming reservation or reporting terms.
                      </p>
                    )}
                  </div>

                  <details className={css.evidence}>
                    <summary>
                      <span>Evidence links & all {allFacts.length} recorded facts</span>
                      <span className={css.summaryMeta}>
                        {evidence.length} source{evidence.length === 1 ? '' : 's'}
                        <ChevronDown aria-hidden="true" size={16} />
                      </span>
                    </summary>
                    <div className={css.evidenceBody}>
                      {otherFacts.length > 0 ? (
                        <>
                          <h5>Recorded facts</h5>
                          <ul className={css.factList}>
                            {otherFacts.map((fact) => (
                              <FactLine key={`${fact.label}-${fact.source}`} fact={fact} />
                            ))}
                          </ul>
                        </>
                      ) : null}
                      <h5>Official sources</h5>
                      {evidence.length > 0 ? (
                        <ul className={css.sourceList}>
                          {evidence.map((source) => (
                            <li key={source.url}>
                              <a href={source.url} target="_blank" rel="noopener noreferrer">
                                {source.title} <ExternalLink aria-hidden="true" size={13} />
                              </a>
                              <span className={css.checked}>Checked {source.checked}</span>
                              {source.evidence ? <p>{source.evidence}</p> : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className={css.muted}>No verified official source links are recorded for this university.</p>
                      )}
                    </div>
                  </details>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <Opportunities schools={schoolList} fundingFirst={fundingFirst}/>
      <section id="simulator" className={css.section} aria-labelledby="simulator-heading">
        <div className={css.sectionHead}>
          <span className={css.micro}>What-if · isolated scenario</span>
          <h2 id="simulator-heading">ORD simulator</h2>
          <p>
            Move your hypothetical ORD date to compare recommendations side by side. This scenario is computed on
            the fly and never changes your saved plan, NS status or calendar.
          </p>
        </div>

        <div className={css.simPanel}>
          <div className={css.simControls}>
            <label htmlFor="what-if-ord">Hypothetical ORD date</label>
            <div className={css.simInputRow}>
              <input
                id="what-if-ord"
                type="date"
                className={css.dateInput}
                value={whatIf}
                onChange={(event) => setWhatIf(event.target.value)}
              />
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={css.secondaryButton}
                  aria-pressed={whatIf === preset.value}
                  onClick={() => setWhatIf(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                className={css.secondaryButton}
                onClick={() => setWhatIf(isValidIsoDate(ord) ? ord : '')}
              >
                <RefreshCw aria-hidden="true" size={15} /> Reset
              </button>
            </div>
            <p className={css.hint}>
              Evaluated as if you are serving NS until the chosen date. Current plan uses status “{status || 'not set'}
              ”{isValidIsoDate(ord) ? ` and ORD ${formatDisplayDate(ord)}` : ' with no valid ORD date'}.
            </p>
          </div>

          {!simulation.valid ? (
            <p className={css.inlineError} role="status">
              <Info aria-hidden="true" size={16} /> {simulation.summary}
            </p>
          ) : simulation.items.length === 0 ? (
            <p className={css.emptyInline}>No universities are selected to compare.</p>
          ) : (
            <>
              <div className={css.simSummary}>
                <strong>{simulation.summary}</strong>
                <span>
                  {simulation.conflicts > 0
                    ? `${simulation.conflicts} scenario${simulation.conflicts === 1 ? '' : 's'} place${
                        simulation.conflicts === 1 ? 's' : ''
                      } ORD on or after a published reporting date — confirm reservation and reconfirmation before relying on that intake.`
                    : 'No published reporting-date conflicts in this scenario. Unpublished reporting dates remain uncertain.'}
                </span>
              </div>

              <div className={css.simRows} role="list" aria-label="What-if comparison">
                <div className={css.simHeader} aria-hidden="true">
                  <span>University</span>
                  <span>Current plan</span>
                  <span>What-if plan</span>
                  <span>Timing & next step</span>
                </div>
                {simulation.items.map((item) => (
                  <div
                    key={item.schoolId}
                    className={css.simRow}
                    role="listitem"
                    data-changed={item.changed ? 'true' : 'false'}
                  >
                    <div className={css.simIdentity}>
                      <strong>{item.schoolId}</strong>
                      <span>{item.schoolName}</span>
                    </div>
                    <div className={css.simCol}>
                      <span className={css.simColHead}>Current plan</span>
                      <span className={css.simLabel}>{item.baseLabel}</span>
                    </div>
                    <div className={css.simCol}>
                      <span className={css.simColHead}>What-if plan</span>
                      <span className={css.simLabel}>{item.whatIfLabel}</span>
                      <span className={css.changeTag} data-changed={item.changed ? 'true' : 'false'}>
                        {item.changed ? 'Changed' : 'Unchanged'}
                      </span>
                    </div>
                    <div className={css.simDetail}>
                      <span className={css.simColHead}>Timing & next step</span>
                      <SimGap item={item} />
                      <p className={css.simNext}>{item.whatIfNextAction}</p>
                      <details className={css.simWhy}>
                        <summary>
                          Why this recommendation applies <ChevronDown aria-hidden="true" size={14} />
                        </summary>
                        <p>{item.whatIfReasoning}</p>
                      </details>
                    </div>
                  </div>
                ))}
              </div>
              <p className={css.hint}>
                Fees, scholarship eligibility, admission chances and unpublished future dates are not modelled.
              </p>
            </>
          )}
        </div>
      </section>

      <section id="calendar" className={css.section} aria-labelledby="calendar-heading">
        <div className={css.sectionHead}>
          <span className={css.micro}>Take it with you</span>
          <h2 id="calendar-heading">Calendar export</h2>
          <p>
            Download published application windows, reporting dates and your ORD as an .ics file for Apple
            Calendar, Google Calendar or Outlook. This is a one-time download, not a synced subscription.
          </p>
        </div>

        <div className={css.calendarPanel}>
          {model.events.length === 0 ? (
            <p className={css.emptyInline}>No verified dates are available to export yet.</p>
          ) : (
            <>
              <div className={css.calendarToolbar}>
                <label className={css.checkRow}>
                  <input
                    type="checkbox"
                    checked={reminder}
                    onChange={(event) => {
                      setReminder(event.target.checked)
                      setExportStatus(null)
                    }}
                  />
                  <span>Include a 1-day reminder alarm</span>
                </label>
                <div className={css.calendarActions}>
                  <button
                    type="button"
                    className={css.secondaryButton}
                    onClick={() => {
                      setExcluded({})
                      setExportStatus(null)
                    }}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className={css.primaryButton}
                    onClick={handleDownload}
                    disabled={selectedEvents.length === 0}
                  >
                    <Download aria-hidden="true" size={16} /> Download .ics ({selectedEvents.length})
                  </button>
                </div>
              </div>

              <fieldset className={css.eventList}>
                <legend>
                  Events selected ({selectedEvents.length} of {model.events.length})
                </legend>
                {model.events.map((event: CalendarEvent) => {
                  const checked = !excluded[event.id]
                  return (
                    <label key={event.id} className={css.eventRow}>
                      <input type="checkbox" checked={checked} onChange={() => toggleEvent(event.id)} />
                      <span className={css.eventText}>
                        <strong>{event.title}</strong>
                        <span>
                          {event.end && event.end !== event.start
                            ? formatDateRange(event.start, event.end)
                            : formatDisplayDate(event.start)}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            </>
          )}
          {exportStatus ? (
            <p className={css.exportStatus} role="status">
              <CheckCircle2 aria-hidden="true" size={16} /> {exportStatus}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  )
}

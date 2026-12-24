'use client'

import SectionNav from '../SectionNav'

import { useId, useMemo, useState } from 'react'
import { ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import Opportunities from '../Opportunities'
import QualificationPicker from '../QualificationPicker'
import {schoolsFor,type Route} from '../../lib/qualifications'
import { applicationWindow } from '../../lib/dates'
import { formatCount } from '../../lib/format'
import type { Uni } from '../../lib/types'
import { buildWindowAxis, feeFacts, formatDay, groupTopics, windowGeometry } from './logic'
import styles from './compare.module.css'

const INDEX_LINKS = [
  { href: '#compare-windows', label: 'Application windows' },
  { href: '#compare-fees', label: 'Fees at a glance' },
  { href: '#compare-topics', label: 'Admissions by topic' },
  { href: '#opportunities', label: 'Programmes & funding' },
  { href: '#compare-sources', label: 'Official sources' },
]

function FactList({ uni, facts }: { uni: Uni; facts: Uni['facts'] }) {
  if (facts.length === 0) {
    return <p className={styles.missing}>Not published in this dataset.</p>
  }

  return (
    <ul className={styles.factList}>
      {facts.map((fact, index) => {
        const source = uni.sources[fact.source]
        return (
          <li key={`${fact.label}-${index}`} className={styles.fact}>
            <span className={styles.factLabel}>{fact.label}</span>
            <p className={styles.factText}>{fact.text}</p>
            {source ? (
              <a className={styles.sourceLink} href={source.url} target="_blank" rel="noopener noreferrer">
                {source.title}
                <ArrowUpRight size={16} aria-hidden="true" className={styles.linkIcon} />
              </a>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function Column({ uni, facts, showName = true }: {
  uni: Uni
  facts: Uni['facts']
  showName?: boolean
}) {
  return (
    <div className={styles.column}>
      <div className={styles.colHead}>
        <span className={styles.badge}>{uni.id}</span>
        {showName ? <span className={styles.colName}>{uni.name}</span> : null}
      </div>
      <FactList uni={uni} facts={facts} />
    </div>
  )
}

export default function ComparePage() {
  const [qualification,setQualification]=useState<Route>('Polytechnic Diploma')
  const universities=useMemo(()=>schoolsFor(qualification),[qualification])
  const baseId = useId()
  const lastIndex = Math.max(universities.length - 1, 0)
  const [leftIndex, setLeftIndex] = useState(0)
  const [rightIndex, setRightIndex] = useState(Math.min(1, lastIndex))

  const left = universities[leftIndex]
  const right = universities[rightIndex]
  const axis = useMemo(() => buildWindowAxis(universities), [universities])
  const canCompare = Boolean(left && right && left.id !== right.id)

  const topics = useMemo(() => (left && right && left.id !== right.id ? groupTopics(left, right) : []), [left, right])

  function picker(side: 'left' | 'right', selected: number, other: number, choose: (index: number) => void) {
    return (
      <label className={styles.field} htmlFor={`${baseId}-${side}`}>
        <span className={styles.fieldLabel}>University {side === 'left' ? 'A' : 'B'}</span>
        <span className={styles.selectWrap}>
          <select id={`${baseId}-${side}`} className={styles.select} value={selected} onChange={(event) => choose(Number(event.target.value))}>
            {universities.map((uni, index) => (
              <option key={uni.id} value={index} disabled={index === other}>{uni.id} · {uni.name}</option>
            ))}
          </select>
        </span>
      </label>
    )
  }

  const swap = () => {
    setLeftIndex(rightIndex)
    setRightIndex(leftIndex)
  }

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <h1 className={styles.title}>Compare universities</h1>
        <p className={styles.lead}>Compare application dates, fees and NS requirements for AY2027/28</p>

        <QualificationPicker value={qualification} onChange={setQualification}/>
        <div className={styles.selectorBar}>
          {picker('left', leftIndex, rightIndex, setLeftIndex)}
          <button type="button" className={styles.swap} onClick={swap} disabled={universities.length < 2} aria-label="Swap universities"
            title="Swap universities">
            <ArrowLeftRight size={16} aria-hidden="true" />
          </button>

          {picker('right', rightIndex, leftIndex, setRightIndex)}
        </div>
      </header>

      {!canCompare || !left || !right ? (
        <p className={styles.notice}>Choose two different universities to compare their windows, fees and published topics.</p>
      ) : (
        <div className={styles.layout}>
          <SectionNav className={styles.index} label="On this page">
            <p className={styles.indexLabel} aria-hidden="true">On this page</p>
            <ul className={styles.indexList}>
              {INDEX_LINKS.map((link) => (
                <li key={link.href}>
                  <a className={styles.indexLink} href={link.href}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </SectionNav>

          <div className={styles.content}>
            <section className={styles.section} id="compare-windows" aria-labelledby={`${baseId}-windows`}>
              <div className={styles.sectionHead}>
                <div>
                  <h2 id={`${baseId}-windows`} className={styles.sectionTitle}>Application windows</h2>
                </div>
                <p className={styles.sectionNote}>
                  Apply separately to each university. Check individual deadlines for fees and supporting documents.
                </p>
              </div>

              <div className={styles.panel}>
                {axis ? (
                  <>
                    <div key={qualification+left.id+right.id} className={styles.windowList}>
                      {[
                        { uni: left, barClass: styles.barA },
                        { uni: right, barClass: styles.barB },
                      ].map(({ uni, barClass }) => {
                        const { open, close } = applicationWindow(uni)
                        const geometry = close ? windowGeometry(open ?? undefined, close, axis) : null
                        return (
                          <div key={uni.id} className={styles.windowRow}>
                            <div className={styles.windowMeta}>
                              <span className={styles.windowUni}>
                                <span className={styles.badge}>{uni.id}</span>
                                <span className={styles.windowName}>{uni.name}</span>
                              </span>
                              <span className={styles.windowRange}>
                                {close
                                  ? `${open ? formatDay(open) : 'Results release'} → ${formatDay(close)}${
                                      geometry?.days ? ` · ${formatCount(geometry.days, 'day')}` : ''
                                    }`
                                  : 'Window not published'}
                              </span>
                            </div>
                            <div className={styles.trackArea}>
                              {axis.ticks.map((tick) => (
                                <span key={tick.value} className={styles.gridLine} style={{ left: `${tick.left}%` }} aria-hidden="true" />
                              ))}
                              {geometry ? (
                                <span className={`${styles.bar} ${barClass}`} style={{ left: `${geometry.left}%`, width: `${geometry.width}%` }}
                                  title={`${uni.id}: ${open ? formatDay(open) : 'Results release'} to ${formatDay(close)}`} />
                              ) : null}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <div className={styles.axis} aria-hidden="true">
                      {axis.ticks.map((tick, index) => (
                        <span
                          key={tick.value}
                          className={`${styles.tick} ${
                            index === 0 ? styles.tickStart : index === axis.ticks.length - 1 ? styles.tickEnd : styles.tickMid
                          }`}
                          style={{ left: `${tick.left}%` }}
                        >
                          {tick.label}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className={styles.missing}>No application windows are published in this dataset.</p>
                )}
              </div>
            </section>

            <section className={styles.section} id="compare-fees" aria-labelledby={`${baseId}-fees`}>
              <div className={styles.sectionHead}>
                <div>
                  <h2 id={`${baseId}-fees`} className={styles.sectionTitle}>Fees at a glance</h2>
                </div>
                <p className={styles.sectionNote}>
                  Application fees and published tuition-fee information, quoted from the official
                  pages for each university.
                </p>
              </div>

              <div className={styles.panel}>
                <div className={styles.pairGrid}><Column uni={left} facts={feeFacts(left)} /><Column uni={right} facts={feeFacts(right)} /></div>
              </div>
            </section>

            <section className={styles.section} id="compare-topics" aria-labelledby={`${baseId}-topics`}>
              <div className={styles.sectionHead}>
                <div>
                  <h2 id={`${baseId}-topics`} className={styles.sectionTitle}>Admissions by topic</h2>
                </div>
                <p className={styles.sectionNote}>
                  All remaining published facts, grouped by topic. Where a university has not
                  published a topic, it is marked rather than inferred.
                </p>
              </div>

              <div>
                {topics.map((topic) => (
                  <article key={topic.id} className={styles.topic}>
                    <div className={styles.topicHead}>
                      <h3 className={styles.topicTitle}>{topic.title}</h3>
                    </div>
                    <div className={styles.pairGrid}>
                      <Column uni={left} facts={topic.left} showName={false} />
                      <Column uni={right} facts={topic.right} showName={false} />
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <Opportunities schools={[left,right]}/>

            <section className={styles.section} id="compare-sources" aria-labelledby={`${baseId}-sources`}>
              <div className={styles.sectionHead}>
                <div>
                  <h2 id={`${baseId}-sources`} className={styles.sectionTitle}>Official sources</h2>
                </div>
                <p className={styles.sectionNote}>
                  Every link opens the university&apos;s own page. Check the official source before
                  acting on a date or fee.
                </p>
              </div>

              <div className={styles.sourcesPanel}>
                <div className={styles.pairGrid}>
                  {[left, right].map((uni) => (
                    <div key={uni.id} className={styles.column}>
                      <div className={styles.colHead}>
                        <span className={styles.badge}>{uni.id}</span>
                        <span className={styles.colName}>{uni.name}</span>
                      </div>
                      <ul className={styles.sourceList}>
                        {uni.sources.map((source, index) => (
                          <li key={`${source.url}-${index}`} className={styles.sourceItem}>
                            <a href={source.url} target="_blank" rel="noopener noreferrer">
                              {source.title}
                              <ArrowUpRight size={16} aria-hidden="true" className={styles.linkIcon} />
                            </a>
                            <span className={styles.checked}>Checked {formatDay(source.checked)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      <p className={styles.footNote}>
        Facts are reproduced from official university pages as recorded in the dataset. Unpublished
        items are shown as unknown; no dates or fees are estimated.
      </p>
    </main>
  )
}

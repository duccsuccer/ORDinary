'use client'

import { useId, useMemo, useState } from 'react'
import Opportunities from '../Opportunities'
import QualificationPicker from '../QualificationPicker'
import {schoolsFor,type Route} from '../../lib/qualifications'
import type { Uni } from '../../lib/types'
import {
  buildWindowAxis,
  feeFacts,
  formatDay,
  groupTopics,
  windowGeometry,
} from './logic'
import styles from './compare.module.css'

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
              <a
                className={styles.sourceLink}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {source.title}
                <span aria-hidden="true"> ↗</span>
              </a>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function Column({
  uni,
  facts,
  showName = true,
}: {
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

function SwapIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4 7h11m0 0-3-3m3 3-3 3M16 13H5m0 0 3-3m-3 3 3 3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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

  const topics = useMemo(
    () => (left && right && left.id !== right.id ? groupTopics(left, right) : []),
    [left, right],
  )

  const swap = () => {
    setLeftIndex(rightIndex)
    setRightIndex(leftIndex)
  }

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>University comparison · AY2027/28</p>
        <h1 className={styles.title}>Compare two universities.</h1>
        <p className={styles.lead}>
          Check when applications overlap and compare fees, NS arrangements and entry requirements.
        </p>

        <QualificationPicker value={qualification} onChange={setQualification}/>
        <div className={styles.selectorBar}>
          <label className={styles.field} htmlFor={`${baseId}-left`}>
            <span className={styles.fieldLabel}>University A</span>
            <span className={styles.selectWrap}>
              <select
                id={`${baseId}-left`}
                className={styles.select}
                value={leftIndex}
                onChange={(event) => setLeftIndex(Number(event.target.value))}
              >
                {universities.map((uni, index) => (
                  <option key={uni.id} value={index} disabled={index === rightIndex}>
                    {uni.id} · {uni.name}
                  </option>
                ))}
              </select>
            </span>
          </label>

          <button
            type="button"
            className={styles.swap}
            onClick={swap}
            disabled={universities.length < 2}
            aria-label="Swap universities"
            title="Swap universities"
          >
            <SwapIcon />
          </button>

          <label className={styles.field} htmlFor={`${baseId}-right`}>
            <span className={styles.fieldLabel}>University B</span>
            <span className={styles.selectWrap}>
              <select
                id={`${baseId}-right`}
                className={styles.select}
                value={rightIndex}
                onChange={(event) => setRightIndex(Number(event.target.value))}
              >
                {universities.map((uni, index) => (
                  <option key={uni.id} value={index} disabled={index === leftIndex}>
                    {uni.id} · {uni.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
        </div>
      </header>

      {!canCompare || !left || !right ? (
        <p className={styles.notice}>
          Choose two different universities to compare their windows, fees and published topics.
        </p>
      ) : (
        <>
          <section className={styles.section} aria-labelledby={`${baseId}-windows`}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.kicker}>01 · Timing</p>
                <h2 id={`${baseId}-windows`} className={styles.sectionTitle}>
                  Application windows
                </h2>
              </div>
              <p className={styles.sectionNote}>
                Apply separately to each university. Check individual deadlines for fees and supporting documents.
              </p>
            </div>

            <div className={styles.panel}>
              {axis ? (
                <>
                  <div className={styles.windowList}>
                    {[
                      { uni: left, barClass: styles.barA },
                      { uni: right, barClass: styles.barB },
                    ].map(({ uni, barClass }) => {
                      const geometry = windowGeometry(uni.open, uni.close, axis)
                      const hasRange = Boolean(
                        (geometry && uni.open && uni.close) || uni.open || uni.close,
                      )
                      return (
                        <div key={uni.id} className={styles.windowRow}>
                          <div className={styles.windowMeta}>
                            <span className={styles.windowUni}>
                              <span className={styles.badge}>{uni.id}</span>
                              <span className={styles.windowName}>{uni.name}</span>
                            </span>
                            <span className={styles.windowRange}>
                              {hasRange
                                ? `${uni.open?formatDay(uni.open):'Results release'} → ${formatDay(uni.close)}${
                                    geometry?.days ? ` · ${geometry.days} days` : ''
                                  }`
                                : 'Window not published'}
                            </span>
                          </div>
                          <div className={styles.trackArea}>
                            {axis.ticks.map((tick) => (
                              <span
                                key={tick.value}
                                className={styles.gridLine}
                                style={{ left: `${tick.left}%` }}
                                aria-hidden="true"
                              />
                            ))}
                            {geometry ? (
                              <span
                                className={`${styles.bar} ${barClass}`}
                                style={{
                                  left: `${geometry.left}%`,
                                  width: `${geometry.width}%`,
                                }}
                                title={`${uni.id}: ${formatDay(uni.open)} to ${formatDay(uni.close)}`}
                              />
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
                          index === 0
                            ? styles.tickStart
                            : index === axis.ticks.length - 1
                              ? styles.tickEnd
                              : styles.tickMid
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

          <section className={styles.section} aria-labelledby={`${baseId}-fees`}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.kicker}>02 · Cost</p>
                <h2 id={`${baseId}-fees`} className={styles.sectionTitle}>
                  Fees at a glance
                </h2>
              </div>
              <p className={styles.sectionNote}>
                Application fees and published tuition-fee information, quoted from the official
                pages for each university.
              </p>
            </div>

            <div className={styles.panel}>
              <div className={styles.pairGrid}>
                <Column uni={left} facts={feeFacts(left)} />
                <Column uni={right} facts={feeFacts(right)} />
              </div>
            </div>
          </section>

          <section className={styles.section} aria-labelledby={`${baseId}-topics`}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.kicker}>03 · Full comparison</p>
                <h2 id={`${baseId}-topics`} className={styles.sectionTitle}>
                  Admissions by topic
                </h2>
              </div>
              <p className={styles.sectionNote}>
                All remaining published facts, grouped by topic. Where a university has not
                published a topic, it is marked rather than inferred.
              </p>
            </div>

            <div>
              {topics.map((topic, index) => (
                <article key={topic.id} className={styles.topic}>
                  <div className={styles.topicHead}>
                    <span className={styles.topicNum}>{String(index + 1).padStart(2, '0')}</span>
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
          <section className={styles.section} aria-labelledby={`${baseId}-sources`}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.kicker}>04 · Evidence</p>
                <h2 id={`${baseId}-sources`} className={styles.sectionTitle}>
                  Official sources
                </h2>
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
                            <span aria-hidden="true"> ↗</span>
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
        </>
      )}

      <p className={styles.footNote}>
        Facts are reproduced from official university pages as recorded in the dataset. Unpublished
        items are shown as unknown; no dates or fees are estimated.
      </p>
    </main>
  )
}

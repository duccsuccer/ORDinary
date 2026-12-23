'use client'
import {useState,useMemo} from 'react'
import QualificationPicker from '../QualificationPicker'
import {schoolsFor,type Route} from '../../lib/qualifications'
import type { Uni } from '../../lib/types'
import styles from './sources.module.css'


type UniSource = Uni['sources'][number]

type EvidenceRow = {
  uni: Uni
  sources: UniSource[]
  windowOk: boolean
  windowText: string
  reportOk: boolean
  reportText: string
  factsOk: boolean
  docsOk: boolean
  gaps: string[]
}

type LogEntry = {
  checked: string
  validDate: boolean
  uniId: string
  source: UniSource
}

function safeHref(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

function sourceAt(uni: Uni, index: number | undefined): UniSource | null {
  if (typeof index !== 'number' || !Number.isInteger(index)) return null
  const list = Array.isArray(uni.sources) ? uni.sources : []
  const source = list[index]
  return source && typeof source === 'object' ? source : null
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
}

function buildRow(uni: Uni): EvidenceRow {
  const sources = Array.isArray(uni.sources) ? uni.sources : []
  const facts = Array.isArray(uni.facts) ? uni.facts : []
  const docs = Array.isArray(uni.docs) ? uni.docs : []
  const gaps: string[] = []
  const format = (value: unknown): string => (typeof value === 'string' && value.trim() !== '' ? value : '')

  const open = format(uni.open)
  const close = format(uni.close)
  const windowSource = sourceAt(uni, uni.windowSource)
  const hasWindowDates = Boolean(open || close)
  const windowOk = Boolean(open && close && windowSource)
  let windowText = 'Dates not yet verified'
  if (open && close) windowText = `${open} → ${close}`
  else if (open) windowText = `Opens ${open} · close not yet verified`
  else if (close) windowText = `Closes ${close} · open not yet verified`
  if (hasWindowDates && !windowSource) windowText += ' · source link missing'
  if (!windowOk) {
    if (!hasWindowDates) gaps.push('Application window dates are not yet verified.')
    else if (!open || !close) gaps.push('Application window is missing one or both dates.')
    else gaps.push('Application window has no linked official source.')
  }

  const report = format(uni.report)
  const reportSource = sourceAt(uni, uni.reportSource)
  const reportOk = Boolean(report && reportSource)
  let reportText = 'Not yet verified'
  if (report) reportText = report
  if (report && !reportSource) reportText += ' · source link missing'
  if (!reportOk) {
    gaps.push(
      report
        ? 'Reporting date has no linked official source.'
        : 'Reporting / matriculation date is not yet verified.',
    )
  }

  const factsOk = facts.length > 0 && facts.every((fact) => sourceAt(uni, fact.source) !== null)
  const docsOk = docs.length > 0 && docs.every((doc) => sourceAt(uni, doc.source) !== null)
  if (facts.length === 0) gaps.push('No supporting facts are recorded yet.')
  else if (!factsOk) {
    const missing = facts.filter((fact) => sourceAt(uni, fact.source) === null).length
    gaps.push(`${missing} fact${missing === 1 ? '' : 's'} missing a source link.`)
  }
  if (docs.length === 0) gaps.push('No document requirements are recorded yet.')
  else if (!docsOk) {
    const missing = docs.filter((doc) => sourceAt(uni, doc.source) === null).length
    gaps.push(`${missing} document requirement${missing === 1 ? '' : 's'} missing a source link.`)
  }
  if (sources.length === 0) gaps.push('No official sources are recorded yet.')

  return { uni, sources, windowOk, windowText, reportOk, reportText, factsOk, docsOk, gaps }
}

function SourceRef({ uni, index }: { uni: Uni; index: number }) {
  const source = sourceAt(uni, index)
  if (!source) {
    return <span className={`${styles.ref} ${styles.unlinked}`}>Source not linked — treat as unverified.</span>
  }
  const href = safeHref(source.url)
  const label = typeof source.title === 'string' && source.title.trim() !== '' ? source.title : 'Official source'
  return (
    <span className={styles.ref}>
      {href ? (
        <a href={href} className={styles.sourceLink} target="_blank" rel="noopener noreferrer">
          {label} <span aria-hidden="true">↗</span>
        </a>
      ) : (
        <span className={styles.unlinked}>{label} — link unavailable, treat as unverified.</span>
      )}
    </span>
  )
}

export default function SourcesPage() {
  const [qualification,setQualification]=useState<Route>('Polytechnic Diploma')
  const universities=useMemo(()=>schoolsFor(qualification),[qualification])
const rows = (Array.isArray(universities) ? universities : []).map(buildRow)

const logEntries: LogEntry[] = rows
  .flatMap((row) =>
    row.sources.map((source) => ({
      checked: typeof source.checked === 'string' ? source.checked : '',
      validDate: isIsoDate(source.checked),
      uniId: row.uni.id,
      source,
    })),
  )
  .sort((a, b) => (b.validDate ? b.checked : '').localeCompare(a.validDate ? a.checked : ''))

const totals = {
  unis: rows.length,
  sources: rows.reduce((sum, row) => sum + row.sources.length, 0),
  facts: rows.reduce((sum, row) => sum + (Array.isArray(row.uni.facts) ? row.uni.facts.length : 0), 0),
  docs: rows.reduce((sum, row) => sum + (Array.isArray(row.uni.docs) ? row.uni.docs.length : 0), 0),
  gaps: rows.reduce((sum, row) => sum + row.gaps.length, 0),
}


  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <header className={styles.hero}>
          <p className={styles.eyebrow}>Data transparency</p>
          <h1 className={styles.title}>University sources</h1>
          <p className={styles.lede}>
            Check application dates, document requirements and NS policies against official university pages for AY2027/28.
          </p>
          <QualificationPicker value={qualification} onChange={setQualification}/>
          <nav className={styles.jump} aria-label="On this page">
            <a href="#matrix">Coverage matrix</a>
            <a href="#evidence">Evidence by university</a>
            <a href="#changelog">Changelog</a>
            <a href="#corrections">Report a correction</a>
          </nav>
        </header>

        <div className={styles.stats} aria-label="Dataset summary">
          <div className={styles.stat}>
            <p className={styles.statValue}>{totals.unis}</p>
            <p className={styles.statLabel}>Universities on file</p>
          </div>
          <div className={styles.stat}>
            <p className={styles.statValue}>{totals.sources}</p>
            <p className={styles.statLabel}>Official sources</p>
          </div>
          <div className={styles.stat}>
            <p className={styles.statValue}>{totals.facts}</p>
            <p className={styles.statLabel}>Recorded facts</p>
          </div>
          <div className={styles.stat}>
            <p className={styles.statValue}>{totals.docs}</p>
            <p className={styles.statLabel}>Document tasks</p>
          </div>
          <div className={styles.stat}>
            <p className={styles.statValue}>{totals.gaps}</p>
            <p className={styles.statLabel}>Open gaps</p>
          </div>
        </div>

        <section className={styles.section} id="matrix" aria-labelledby="matrix-title">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>01 — Evidence matrix</p>
              <h2 className={styles.h2} id="matrix-title">
                Coverage at a glance
              </h2>
              <p className={styles.sectionNote}>
                <strong>Sourced</strong> means the field is published with a linked official page. <strong>Gap</strong>{' '}
                means it has not been verified — treat it as unknown and check the university&apos;s official site
                directly.
              </p>
            </div>
          </div>

          <div
            className={styles.tableWrap}
            role="region"
            aria-label="University evidence coverage matrix"
            tabIndex={0}
          >
            <table className={styles.matrix}>
              <caption className={styles.srOnly}>
                Coverage of application window, reporting date, facts, documents and sources for each university
              </caption>
              <thead>
                <tr>
                  <th scope="col">University</th>
                  <th scope="col">Application window</th>
                  <th scope="col">Reporting date</th>
                  <th scope="col">Facts</th>
                  <th scope="col">Documents</th>
                  <th scope="col">Sources</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.uni.id}>
                    <th scope="row" className={styles.uniCell}>
                      <span className={styles.uniId}>{row.uni.id}</span>
                      {row.uni.name}
                    </th>
                    <td>
                      <span className={`${styles.pill} ${row.windowOk ? styles.ok : styles.gap}`}>
                        {row.windowOk ? 'Sourced' : 'Gap'}
                      </span>
                      <span className={styles.cellSub}>{row.windowText}</span>
                    </td>
                    <td>
                      <span className={`${styles.pill} ${row.reportOk ? styles.ok : styles.gap}`}>
                        {row.reportOk ? 'Sourced' : 'Gap'}
                      </span>
                      <span className={styles.cellSub}>{row.reportText}</span>
                    </td>
                    <td>
                      <span className={`${styles.pill} ${row.factsOk ? styles.ok : styles.gap}`}>
                        {row.factsOk ? 'Sourced' : 'Gap'}
                      </span>
                      <span className={styles.cellSub}>
                        {Array.isArray(row.uni.facts) ? row.uni.facts.length : 0} recorded
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.pill} ${row.docsOk ? styles.ok : styles.gap}`}>
                        {row.docsOk ? 'Sourced' : 'Gap'}
                      </span>
                      <span className={styles.cellSub}>
                        {Array.isArray(row.uni.docs) ? row.uni.docs.length : 0} tasks
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.pill} ${row.sources.length > 0 ? styles.ok : styles.gap}`}>
                        {row.sources.length > 0 ? 'Sourced' : 'Gap'}
                      </span>
                      <span className={styles.cellSub}>{row.sources.length} listed</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.section} id="evidence" aria-labelledby="evidence-title">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>02 — Evidence by university</p>
              <h2 className={styles.h2} id="evidence-title">
                Facts, documents and official links
              </h2>
              <p className={styles.sectionNote}>
                Every recorded fact and document task points to the source index it was taken from. Missing sources are
                flagged rather than hidden.
              </p>
            </div>
          </div>

          <div className={styles.cards}>
            {rows.map((row) => {
              const facts = Array.isArray(row.uni.facts) ? row.uni.facts : []
              const docs = Array.isArray(row.uni.docs) ? row.uni.docs : []
              return (
                <article className={styles.card} key={row.uni.id} aria-labelledby={`uni-${row.uni.id}`}>
                  <div className={styles.cardHead}>
                    <span className={styles.badge}>{row.uni.id}</span>
                    <h3 className={styles.cardTitle} id={`uni-${row.uni.id}`}>
                      {row.uni.name}
                    </h3>
                  </div>

                  <div>
                    <h4 className={styles.subhead}>Facts</h4>
                    {facts.length > 0 ? (
                      <ul className={styles.list}>
                        {facts.map((fact, index) => (
                          <li className={styles.item} key={`${row.uni.id}-fact-${index}`}>
                            <div className={styles.itemLabel}>{fact.label}</div>
                            <p className={styles.itemText}>{fact.text}</p>
                            <SourceRef uni={row.uni} index={fact.source} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className={styles.missing}>No facts recorded yet — this is an open gap.</p>
                    )}
                  </div>

                  <div>
                    <h4 className={styles.subhead}>Document requirements</h4>
                    {docs.length > 0 ? (
                      <ul className={styles.list}>
                        {docs.map((doc, index) => (
                          <li className={styles.item} key={`${row.uni.id}-doc-${index}`}>
                            <p className={styles.itemText}>{doc.task}</p>
                            <SourceRef uni={row.uni} index={doc.source} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className={styles.missing}>No document requirements recorded yet — this is an open gap.</p>
                    )}
                  </div>

                  <div>
                    <h4 className={styles.subhead}>Official sources</h4>
                    {row.sources.length > 0 ? (
                      <ul className={styles.list}>
                        {row.sources.map((source, index) => {
                          const href = safeHref(source.url)
                          return (
                            <li className={styles.item} key={`${row.uni.id}-source-${index}`}>
                              <p className={styles.itemLabel}>
                                {href ? (
                                  <a
                                    href={href}
                                    className={styles.sourceLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    {source.title} <span aria-hidden="true">↗</span>
                                  </a>
                                ) : (
                                  <span className={styles.unlinked}>{source.title} — link unavailable</span>
                                )}
                              </p>
                              <p className={styles.sourceMeta}>
                                Checked {isIsoDate(source.checked) ? source.checked : '— not recorded'}
                              </p>
                              {source.evidence ? <p className={styles.itemText}>{source.evidence}</p> : null}
                            </li>
                          )
                        })}
                      </ul>
                    ) : (
                      <p className={styles.missing}>No official sources recorded yet — this is an open gap.</p>
                    )}
                  </div>

                  <div className={styles.gaps} aria-label={`Recorded gaps for ${row.uni.name}`}>
                    <p className={styles.gapsTitle}>Gaps to verify</p>
                    {row.gaps.length > 0 ? (
                      <ul className={styles.gapList}>
                        {row.gaps.map((gap) => (
                          <li key={gap}>{gap}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className={styles.gapsNone}>No recorded gaps — all listed fields link to an official source.</p>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className={styles.section} id="changelog" aria-labelledby="changelog-title">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>03 — Changelog</p>
              <h2 className={styles.h2} id="changelog-title">
                Verification history
              </h2>
              <p className={styles.sectionNote}>
                Built from the checked dates recorded against each source across its verification history. Nothing here
                is invented: if a check date was not recorded, it is shown as undated. Always re-check the linked
                official page before acting on a deadline.
              </p>
            </div>
          </div>

          {logEntries.length > 0 ? (
            <ol className={styles.log}>
              {logEntries.map((entry, index) => {
                const href = safeHref(entry.source.url)
                return (
                  <li className={styles.logItem} key={`${entry.uniId}-log-${index}`}>
                    <div className={styles.logTop}>
                      <time
                        className={styles.logDate}
                        dateTime={entry.validDate ? entry.checked : undefined}
                      >
                        {entry.validDate ? entry.checked : 'Undated'}
                      </time>
                      <span className={styles.logUni}>{entry.uniId}</span>
                    </div>
                    <p className={styles.logTitle}>
                      {href ? (
                        <a href={href} className={styles.sourceLink} target="_blank" rel="noopener noreferrer">
                          {entry.source.title} <span aria-hidden="true">↗</span>
                        </a>
                      ) : (
                        <span className={styles.unlinked}>{entry.source.title}</span>
                      )}
                    </p>
                    {entry.source.evidence ? (
                      <p className={styles.logEvidence}>{entry.source.evidence}</p>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className={styles.missing}>No source verifications have been recorded yet.</p>
          )}
        </section>

        <section className={styles.section} id="corrections" aria-labelledby="corrections-title">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>04 — Corrections</p>
              <h2 className={styles.h2} id="corrections-title">
                Report a correction
              </h2>
            </div>
          </div>

          <div className={styles.correction}>
            <div className={styles.copy}>
              <p>
                If a date, policy, fact or document requirement here is wrong, out of date or missing, report it. Every
                correction is checked against the official university or government page before the dataset and its
                changelog are updated.
              </p>
              <ol className={styles.steps}>
                <li>
                  <span>
                    Name the university and the exact field or statement that is wrong, out of date or missing.
                  </span>
                </li>
                <li>
                  <span>
                    Link the official <code className={styles.code}>https://</code> page that shows the correct
                    information, plus the date you checked it.
                  </span>
                </li>
                <li>
                  <span>
                    <a href="https://github.com/duccsuccer/NSTRACKER/issues/new">Open an issue</a> if you have repository access, or share the report with the person who sent you ORDinary.
                  </span>
                </li>
              </ol>
              <p className={styles.finePrint}>
                Please do not include NRIC numbers, personal results, transcripts or other sensitive information. Only
                official university and government sources can confirm a correction.
              </p>
            </div>

            <div>
              <p className={styles.templateLabel}>Copyable report template</p>
              <pre className={styles.template} aria-label="Correction report template">
                {`ORDinary correction report
University:
Field / statement:
What is wrong, out of date or missing:
Official source URL (https):
Date checked (YYYY-MM-DD):
Suggested correction:`}
              </pre>
              <p className={styles.finePrint}>
                ORDinary is an independent planning tool and is not affiliated with any university. Always confirm
                deadlines and policies on the official pages linked on this page.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}

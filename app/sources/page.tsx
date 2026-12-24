'use client'

import SectionNav from '../SectionNav'
import {useState,useMemo} from 'react'
import {ArrowUpRight, Check, CircleHelp} from 'lucide-react'
import QualificationPicker from '../QualificationPicker'
import {schoolsFor,type Route} from '../../lib/qualifications'
import type { Uni } from '../../lib/types'
import { applicationWindow, isValidIsoDate as isIsoDate } from '../../lib/dates'
import { safeHttpUrl as safeHref } from '../../lib/export'
import { formatCount } from '../../lib/format'
import styles from './sources.module.css'


type UniSource = Uni['sources'][number]

const INDEX_LINKS = [
  { href: '#matrix', label: 'Source coverage' },
  { href: '#evidence', label: 'Evidence by university' },
  { href: '#changelog', label: 'Changelog' },
  { href: '#corrections', label: 'Report a correction' },
]

function sourceAt(uni: Uni, index: number | undefined): UniSource | null {
  if (typeof index !== 'number' || !Number.isInteger(index)) return null
  const list = Array.isArray(uni.sources) ? uni.sources : []
  const source = list[index]
  return source && safeHref(source.url) && source.evidence?.trim() && isIsoDate(source.checked) ? source : null
}

function buildRow(uni: Uni) {
  const sources = Array.isArray(uni.sources) ? uni.sources : []
  const facts = Array.isArray(uni.facts) ? uni.facts : []
  const docs = Array.isArray(uni.docs) ? uni.docs : []
  const gaps: string[] = []
  const { open, close } = applicationWindow(uni)
  const windowOk = Boolean(close && sourceAt(uni, uni.windowSource))
  let windowText = close ? `${open ?? 'Results release'} → ${close}` : 'Dates not yet verified'
  if (!close) gaps.push('Application window dates are missing or inconsistent.')
  else if (!windowOk) {
    windowText += ' · source link missing'
    gaps.push('Application window has no linked official source.')
  }

  const report = isIsoDate(uni.report) ? uni.report : ''
  const reportSource = sourceAt(uni, uni.reportSource)
  const reportOk = Boolean(report && reportSource)
  let reportText = 'Not yet verified'
  if (report) reportText = report
  if (report && !reportSource) reportText += ' · source link missing'
  if (!reportOk) {
    gaps.push(report ? 'Reporting date has no linked official source.' : 'Reporting / matriculation date is not yet verified.')
  }

  function checkLinks(items: { source: number }[], noun: string, empty: string) {
    const missing = items.filter(item => !sourceAt(uni, item.source)).length
    if (!items.length) gaps.push(empty)
    else if (missing) gaps.push(`${missing} ${noun}${missing === 1 ? '' : 's'} missing a source link.`)
    return items.length > 0 && missing === 0
  }
  const factsOk = checkLinks(facts, 'fact', 'No supporting facts are recorded yet.')
  const docsOk = checkLinks(docs, 'document requirement', 'No document requirements are recorded yet.')
  if (sources.length === 0) gaps.push('No official sources are recorded yet.')

  return { uni, sources, facts, docs, windowOk, windowText, reportOk, reportText, factsOk, docsOk, gaps }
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
        <a href={href} className={styles.sourceLink} target="_blank" rel="noopener noreferrer">{label} <ArrowUpRight size={16} aria-hidden="true" className={styles.linkIcon} /></a>
      ) : (
        <span className={styles.unlinked}>{label} — link unavailable, treat as unverified.</span>
      )}
    </span>
  )
}

function Coverage({ ok, detail }: { ok: boolean; detail: string }) {
  return (
    <td>
      <div className={ok ? styles.ok : styles.gap}>
        {ok ? <Check aria-hidden="true" size={16}/> : <CircleHelp aria-hidden="true" size={16}/>}
        <span><span className={styles.srOnly}>{ok ? 'Sourced' : 'Gap'} </span>{detail}</span>
      </div>
    </td>
  )
}

export default function SourcesPage() {
  const [qualification, setQualification] = useState<Route>('Polytechnic Diploma')
  const rows = useMemo(() => schoolsFor(qualification).map(buildRow), [qualification])
  const logEntries = rows.flatMap(row => row.sources.map(source => ({
    checked: typeof source.checked === 'string' ? source.checked : '',
    validDate: isIsoDate(source.checked), uniId: row.uni.id, source,
  }))).sort((a, b) => (b.validDate ? b.checked : '').localeCompare(a.validDate ? a.checked : ''))

  const totals = {
    'Universities': rows.length,
    'Official sources': logEntries.length,
    'Recorded facts': rows.reduce((sum, row) => sum + row.facts.length, 0),
    'Document tasks': rows.reduce((sum, row) => sum + row.docs.length, 0),
    'Unverified items': rows.reduce((sum, row) => sum + row.gaps.length, 0),
  }

  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <header className={styles.hero}>
          <h1 className={styles.title}>University sources</h1>
          <p className={styles.lede}>
            Check AY2027/28 deadlines, required documents and NS policies against each university’s published guidance.
          </p>
          <QualificationPicker value={qualification} onChange={setQualification}/>
        </header>

        <div key={qualification} className={styles.stats} aria-label="Dataset summary">
          {Object.entries(totals).map(([label, value]) => (
            <div key={label} className={styles.stat}><p className={styles.statValue}>{value}</p><p className={styles.statLabel}>{label}</p></div>
          ))}
        </div>

        <div className={styles.layout}>
          <SectionNav className={styles.index} label="On this page">
            <p className={styles.indexLabel} aria-hidden="true">On this page</p>
            <ul className={styles.indexList}>
              {INDEX_LINKS.map(({ href, label }) => (
                <li key={href}>
                  <a className={styles.indexLink} href={href}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </SectionNav>

          <div className={styles.content}>
            <section className={styles.section} id="matrix" aria-labelledby="matrix-title">
              <div className={styles.sectionHead}>
                <div>
                  <h2 className={styles.h2} id="matrix-title">Source coverage</h2>
                  <p className={styles.sectionNote}>
                    A check means the university has published supporting information. Confirm any unverified dates directly with admissions.
                  </p>
                </div>
              </div>

              <div className={styles.tableWrap} role="region" aria-label="University evidence coverage matrix" tabIndex={0}>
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
                        <th scope="row" className={styles.uniCell}><a className={styles.uniId} href={"#uni-"+row.uni.id}>{row.uni.id}</a><span className={styles.uniName}>{row.uni.name}</span></th>
                        <Coverage ok={row.windowOk} detail={row.windowText} />
                        <Coverage ok={row.reportOk} detail={row.reportText} />
                        <Coverage ok={row.factsOk} detail={`${row.facts.length} recorded`} />
                        <Coverage ok={row.docsOk} detail={formatCount(row.docs.length, 'task')} />
                        <Coverage ok={row.sources.length > 0} detail={`${row.sources.length} listed`} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={styles.section} id="evidence" aria-labelledby="evidence-title">
              <div className={styles.sectionHead}>
                <div>
                  <h2 className={styles.h2} id="evidence-title">Facts, documents and official links</h2>
                  <p className={styles.sectionNote}>
                    Follow the links under each item to read the original guidance. We flag any missing sources.
                  </p>
                </div>
              </div>

              <div className={styles.cards}>
                {rows.map((row) => {
                  const { facts, docs } = row
                  return (
                    <article className={styles.card} key={row.uni.id} aria-labelledby={`uni-${row.uni.id}`}>
                      <div className={styles.cardHead}>
                        <span className={styles.badge}>{row.uni.id}</span>
                        <h3 className={styles.cardTitle} id={`uni-${row.uni.id}`}>{row.uni.name}</h3>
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
                                      <a href={href} className={styles.sourceLink} target="_blank" rel="noopener noreferrer">
                                        {source.title} <ArrowUpRight size={16} aria-hidden="true" className={styles.linkIcon} />
                                      </a>
                                    ) : (
                                      <span className={styles.unlinked}>{source.title} — link unavailable</span>
                                    )}
                                  </p>
                                  <p className={styles.sourceMeta}>Checked {isIsoDate(source.checked) ? source.checked : '— not recorded'}</p>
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
                          <ul className={styles.gapList}>{row.gaps.map((gap) => ( <li key={gap}>{gap}</li> ))}</ul>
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
                  <h2 className={styles.h2} id="changelog-title">Verification history</h2>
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
                          <time className={styles.logDate} dateTime={entry.validDate ? entry.checked : undefined}>
                            {entry.validDate ? entry.checked : 'Undated'}
                          </time>
                          <span className={styles.logUni}>{entry.uniId}</span>
                        </div>
                        <p className={styles.logTitle}>
                          {href ? (
                            <a href={href} className={styles.sourceLink} target="_blank" rel="noopener noreferrer">
                              {entry.source.title} <ArrowUpRight size={16} aria-hidden="true" className={styles.linkIcon} />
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
                  <h2 className={styles.h2} id="corrections-title">Report a correction</h2>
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
                      <span>Name the university and the exact field or statement that is wrong, out of date or missing.</span>
                    </li>
                    <li>
                      <span>
                        Link the official <code className={styles.code}>https://</code> page that shows the correct
                        information, plus the date you checked it.
                      </span>
                    </li>
                    <li>
                      <span>
                        <a href="https://github.com/duccsuccer/NSTRACKER/issues/new">Open an issue <ArrowUpRight size={16} aria-hidden="true" className={styles.linkIcon} /></a> if you have repository access, or share the report with the person who sent you ORDinary.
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
        </div>
      </div>
    </main>
  )
}

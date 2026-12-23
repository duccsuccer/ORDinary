'use client'

import { ExternalLink } from 'lucide-react'
import type { Uni } from '../../lib/types'
import styles from './Returning.module.css'

type ReturningProps = {
  schools: Uni[]
  ord: string
  today: string
  accepted: string[]
  done: string[]
  onChange: (ids: string[]) => void
}

type Plan = {
  factLabels: string[]
  tasks: { key: string; label: string }[]
}

const PLANS: Record<string, Plan> = {
  NUS: {
    factLabels: ['NS reservation'],
    tasks: [
      { key: 'confirm', label: 'Follow NUS returning-NSman confirmation instructions for AY2027/28.' },
      { key: 'form', label: 'If your ORD is on or after 2 August 2027, submit the change-of-enrolment-year form to keep the reserved programme.' },
      { key: 'accept', label: 'Accept the offer through the Applicant Portal to reserve the place while you serve full-time NS.' },
    ],
  },
  NTU: {
    factLabels: ['NS / returning NSmen'],
    tasks: [
      { key: 'letters', label: 'Track the acknowledgement letter and later confirmation email as separate steps.' },
      { key: 'medical', label: 'If matriculating in August 2027, watch for the pre-enrolment medical check-up email (March/April 2027).' },
      { key: 'defer', label: 'If you cannot matriculate as planned, ask NTU about the Form for Returning National Servicemen.' },
    ],
  },
  SMU: {
    factLabels: ['NS reservation / returning NSman'],
    tasks: [
      { key: 'accept', label: 'If you are offered a place while serving, accept it to secure the reservation during NS.' },
      { key: 'confirm', label: 'Confirm your return with SMU before ORD and follow the confirmation email for your intake.' },
    ],
  },
  SIT: {
    factLabels: ['NS deferment and reserved place', 'NS disruption / ORD after term start'],
    tasks: [
      { key: 'accept', label: 'Apply in the window and accept the offer by the deadline to reserve your place until full-time NS is completed.' },
      { key: 'default', label: 'Check that your reserved offer is confirmed by default; from AY2025 there is no separate returning-NSman confirmation exercise.' },
      { key: 'disruption', label: 'If ORD falls after term start, check with SIT about seeking NS disruption; if not approved, SIT reviews and amends the matriculation year.' },
    ],
  },
  SUTD: {
    factLabels: ['NS policy'],
    tasks: [
      { key: 'scope', label: 'Confirm with SUTD whether the SHARP FAQ reservation guidance applies to your programme.' },
      { key: 'intake', label: 'Ask SUTD how the immediate-intake-after-ORD description applies to your ORD date.' },
    ],
  },
  SUSS: {
    factLabels: ['NS policy'],
    tasks: [
      { key: 'reserve', label: 'Ask SUSS whether you can reserve a place for up to two years while awaiting enlistment or serving NS.' },
      { key: 'date', label: 'Ask SUSS to confirm your return date.' },
    ],
  },
}

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
const taskId = (schoolId: string, key: string) => `returning:${schoolId}:${key}`

export default function Returning({ schools, ord, accepted, done, onChange }: ReturningProps) {
  const chosen = schools.filter((school) => accepted.includes(school.id) && PLANS[school.id])
  if (!chosen.length) return null

  function toggle(id: string) {
    onChange(done.includes(id) ? done.filter((item) => item !== id) : [...done, id])
  }

  return (
    <section className={styles.root} aria-labelledby="returning-title">
      <header className={styles.intro}>
        <p className={styles.micro}>Returning NSmen</p>
        <h2 id="returning-title">Returning after National Service</h2>
        <p className={styles.lede}>
          Shown for schools you marked Accepted or Reserved. Those entries are your own record,
          not university confirmation. Confirm your place and return date with each university.
        </p>
      </header>

      <div className={styles.list}>
        {chosen.map((school) => {
          const plan = PLANS[school.id]
          const facts = school.facts.filter((fact) => plan.factLabels.includes(fact.label))
          const links = [...new Set(facts.map(f=>school.sources[f.source]))]
            .filter((source) => source && /^https?:\/\//i.test(source.url))
          const checkedCount = plan.tasks.filter((task) => done.includes(taskId(school.id, task.key))).length

          return (
            <article key={school.id} className={styles.card} aria-labelledby={`returning-${school.id}`}>
              <div className={styles.head}>
                <div>
                  <span className={styles.id}>{school.id}</span>
                  <h3 id={`returning-${school.id}`}>{school.name}</h3>
                </div>
                <span className={styles.progress}>{checkedCount} of {plan.tasks.length} checked</span>
              </div>

              {facts.length ? (
                <div className={styles.guidance}>
                  {facts.map((fact) => (
                    <p key={fact.label}><strong>{fact.label}:</strong> {fact.text}</p>
                  ))}
                </div>
              ) : (
                <p className={styles.guidance}>
                  No reviewed returning-NSman guidance is attached to this school record. Check the
                  official source directly.
                </p>
              )}

              {school.id === 'NUS' && isDate(ord) && ord >= '2027-08-02' && (
                <p className={styles.flag} role="note">
                  Your ORD ({ord}) is on or after 2 August 2027. NUS states the
                  change-of-enrolment-year form is required to keep the reserved programme.
                </p>
              )}
              {school.id === 'SUTD' && (
                <p className={styles.flag} role="note">
                  Scope check: this guidance comes from the SHARP special programme FAQ, not a
                  general SUTD admissions page.
                </p>
              )}

              <div className={styles.evidence}>
                {links.length ? links.map((source) => (
                  <span key={source.url}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer">
                      {source.title} <ExternalLink size={14} aria-hidden="true" />
                    </a>
                    {source.checked && <small>Checked {source.checked}</small>}
                  </span>
                )) : (
                  <small>Evidence link unavailable in the reviewed data.</small>
                )}
              </div>

              <ul className={styles.checklist}>
                {plan.tasks.map((task) => {
                  const id = taskId(school.id, task.key)
                  const checked = done.includes(id)
                  return (
                    <li key={task.key} className={checked ? styles.checked : undefined}>
                      <label htmlFor={id}>
                        <input id={id} type="checkbox" checked={checked} onChange={() => toggle(id)} />
                        <span>{task.label}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </article>
          )
        })}
      </div>
    </section>
  )
}

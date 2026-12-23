// Pure, deterministic NS planning engine for the overview dashboard.
// No React, DOM, storage or network access. Dates are ISO YYYY-MM-DD
// interpreted as calendar days in Singapore (UTC arithmetic, no DST).

import type { Uni } from '../../lib/types'
import type { CalendarEvent } from '../../lib/export'

export const NS_STATUSES = ['Serving', 'Awaiting', 'Completed'] as const
export type NSStatus = (typeof NS_STATUSES)[number]

export const RECOMMENDATION_STATES = [
  'APPLY_NOW',
  'APPLY_AND_RESERVE',
  'PREPARE_FOR_NEXT_CYCLE',
  'WAIT_FOR_NEXT_CYCLE',
  'CONFIRM_WITH_UNIVERSITY',
  'INSUFFICIENT_INFORMATION',
] as const
export type RecommendationState = (typeof RECOMMENDATION_STATES)[number]

export type WindowState = 'open' | 'upcoming' | 'closed' | 'unknown'
export type Severity = 'critical' | 'important' | 'advisory' | 'info'
export type MatriculationTiming = 'before-report' | 'same-day' | 'after-report' | 'unknown'

export type OverviewInput = {
  ord: string
  status: string
  today: string
}

export type Warning = {
  id: string
  severity: Severity
  title: string
  what: string
  why: string
  action: string
  when: string
  schoolId?: string
  url?: string
}

export type Recommendation = {
  schoolId: string
  schoolName: string
  state: RecommendationState
  label: string
  reasoning: string
  nextAction: string
  window: WindowState
  open: string | null
  close: string | null
  report: string | null
  ord: string | null
  daysToOpen: number | null
  daysToClose: number | null
  gapToReport: number | null
  matriculation: MatriculationTiming
}

export type EvidenceFact = {
  label: string
  text: string
  source: number
  url?: string
}

export type EvidenceSource = {
  title: string
  url: string
  checked: string
  evidence: string
}

export type OrdCountdown = {
  label: string
  detail: string
  phase: 'until' | 'today' | 'passed' | 'completed' | 'awaiting' | 'unknown'
}

export type NextDeadline = {
  schoolId: string
  schoolName: string
  date: string
  days: number | null
}

export type TimelineBar = {
  key: string
  schoolId: string
  start: string
  end: string
  left: number
  width: number
  state: WindowState
  clippedStart: boolean
  clippedEnd: boolean
  url?: string
}

export type TimelineMarker = {
  key: string
  kind: 'deadline' | 'report' | 'ord'
  schoolId?: string
  label: string
  date: string
  left: number
  daysFromToday: number | null
}

export type TimelineYear = {
  year: number
  start: string
  end: string
  days: number
  bars: TimelineBar[]
  milestones: TimelineMarker[]
  todayLeft: number | null
}

export type SimulationItem = {
  schoolId: string
  schoolName: string
  baseState: RecommendationState
  whatIfState: RecommendationState
  baseLabel: string
  whatIfLabel: string
  whatIfReasoning: string
  whatIfNextAction: string
  changed: boolean
  report: string | null
  gapToReport: number | null
  whatIfWindow: WindowState
}

export type Simulation = {
  whatIfOrd: string
  valid: boolean
  items: SimulationItem[]
  changedCount: number
  conflicts: number
  summary: string
}

export type OverviewModel = {
  today: string
  todayValid: boolean
  ord: string
  ordValid: boolean
  status: string
  nsStatus: NSStatus | null
  daysToOrd: number | null
  ordCountdown: OrdCountdown
  recommendations: Recommendation[]
  warnings: Warning[]
  events: CalendarEvent[]
  timeline: TimelineYear[]
  top: Recommendation | null
  nextDeadline: NextDeadline | null
  counts: Record<RecommendationState, number>
}

const DAY_MS = 86_400_000
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const STATE_LABELS: Record<RecommendationState, string> = {
  APPLY_NOW: 'Apply now',
  APPLY_AND_RESERVE: 'Apply and confirm reservation',
  PREPARE_FOR_NEXT_CYCLE: 'Prepare for the next cycle',
  WAIT_FOR_NEXT_CYCLE: 'Wait for next-cycle dates',
  CONFIRM_WITH_UNIVERSITY: 'Confirm with the university',
  INSUFFICIENT_INFORMATION: 'Gather missing information',
}

const STATE_PRIORITY: Record<RecommendationState, number> = {
  APPLY_AND_RESERVE: 0,
  APPLY_NOW: 1,
  CONFIRM_WITH_UNIVERSITY: 2,
  INSUFFICIENT_INFORMATION: 3,
  PREPARE_FOR_NEXT_CYCLE: 4,
  WAIT_FOR_NEXT_CYCLE: 5,
}

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  important: 3,
  advisory: 2,
  info: 1,
}

const NS_FACT_RE =
  /national service|\bns\b|nsmen|\bord\b|reserv|matriculat|disruption|defer|enlist|reporting|returning|full[- ]time ns/i

export function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && parseIsoDate(value) !== null
}

/** Strict YYYY-MM-DD to UTC midnight milliseconds, or null. */
export function parseIsoDate(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const match = ISO_RE.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null
  const ms = Date.UTC(year, month - 1, day)
  const date = new Date(ms)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return ms
}

function isoFromMs(ms: number): string {
  const date = new Date(ms)
  const y = String(date.getUTCFullYear()).padStart(4, '0')
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: string, to: string): number | null {
  const a = parseIsoDate(from)
  const b = parseIsoDate(to)
  if (a === null || b === null) return null
  return Math.round((b - a) / DAY_MS)
}

export function addDaysIso(date: string, days: number): string | null {
  const ms = parseIsoDate(date)
  if (ms === null || !Number.isFinite(days)) return null
  return isoFromMs(ms + Math.trunc(days) * DAY_MS)
}

/** Add calendar months, clamping to the last day of the target month. */
export function shiftMonthsIso(date: string, months: number): string | null {
  const ms = parseIsoDate(date)
  if (ms === null || !Number.isFinite(months)) return null
  const d = new Date(ms)
  const totalMonths = d.getUTCFullYear() * 12 + d.getUTCMonth() + Math.trunc(months)
  const year = Math.floor(totalMonths / 12)
  const month = ((totalMonths % 12) + 12) % 12
  if (year < 1000 || year > 9999) return null
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const day = Math.min(d.getUTCDate(), lastDay)
  return isoFromMs(Date.UTC(year, month, day))
}

export function formatDisplayDate(date: string | null | undefined): string {
  const ms = parseIsoDate(date)
  if (ms === null) return 'Not published'
  const d = new Date(ms)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export function formatDateRange(start: string | null | undefined, end: string | null | undefined): string {
  if (isValidIsoDate(start) && isValidIsoDate(end)) {
    return `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`
  }
  if (isValidIsoDate(start)) return `Opens ${formatDisplayDate(start)}`
  if (isValidIsoDate(end)) return `Closes ${formatDisplayDate(end)}`
  return 'Dates not published'
}

export function isSafeHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') return false
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function toNsStatus(value: unknown): NSStatus | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return (NS_STATUSES as readonly string[]).includes(trimmed) ? (trimmed as NSStatus) : null
}

export function getSource(school: Uni, index: unknown): Uni['sources'][number] | null {
  if (!school || !Array.isArray(school.sources) || typeof index !== 'number') return null
  if (!Number.isInteger(index) || index < 0 || index >= school.sources.length) return null
  const source = school.sources[index]
  if (!source || typeof source.title !== 'string' || typeof source.url !== 'string') return null
  return source
}

export function getSourceUrl(school: Uni, index: unknown): string | undefined {
  const source = getSource(school, index)
  return source && isSafeHttpUrl(source.url) ? source.url : undefined
}

export function getEvidence(school: Uni): EvidenceSource[] {
  if (!school || !Array.isArray(school.sources)) return []
  const out: EvidenceSource[] = []
  const seen = new Set<string>()
  for (const source of school.sources) {
    if (!source || typeof source.title !== 'string' || !isSafeHttpUrl(source.url)) continue
    if (seen.has(source.url)) continue
    seen.add(source.url)
    out.push({
      title: source.title,
      url: source.url,
      checked: isValidIsoDate(source.checked) ? formatDisplayDate(source.checked) : 'Check date not recorded',
      evidence: typeof source.evidence === 'string' ? source.evidence : '',
    })
  }
  return out
}

export function getNsFacts(school: Uni): EvidenceFact[] {
  if (!school || !Array.isArray(school.facts)) return []
  const out: EvidenceFact[] = []
  for (const fact of school.facts) {
    if (!fact || typeof fact.label !== 'string' || typeof fact.text !== 'string') continue
    if (!NS_FACT_RE.test(fact.label) && !NS_FACT_RE.test(fact.text)) continue
    out.push({
      label: fact.label,
      text: fact.text,
      source: fact.source,
      url: getSourceUrl(school, fact.source),
    })
  }
  return out
}

export function getAllFacts(school: Uni): EvidenceFact[] {
  if (!school || !Array.isArray(school.facts)) return []
  const out: EvidenceFact[] = []
  for (const fact of school.facts) {
    if (!fact || typeof fact.label !== 'string' || typeof fact.text !== 'string') continue
    out.push({
      label: fact.label,
      text: fact.text,
      source: fact.source,
      url: getSourceUrl(school, fact.source),
    })
  }
  return out
}

export function windowState(school: Uni, today: string): WindowState {
  const open = parseIsoDate(school?.open)
  const close = parseIsoDate(school?.close)
  const now = parseIsoDate(today)
  if (close!==null && open===null && now!==null && now>close)return 'closed'
  if (open === null || close === null || now === null || open > close) return 'unknown'
  if (now < open) return 'upcoming'
  if (now > close) return 'closed'
  return 'open'
}

function schoolName(school: Uni): string {
  return typeof school?.name === 'string' && school.name.trim() !== '' ? school.name : String(school?.id ?? 'University')
}

function schoolId(school: Uni): string {
  return typeof school?.id === 'string' && school.id.trim() !== '' ? school.id : 'UNI'
}

function makeInsufficient(
  school: Uni,
  reasoning: string,
  nextAction: string,
  base: Pick<Recommendation, 'window' | 'open' | 'close' | 'report' | 'ord' | 'daysToOpen' | 'daysToClose' | 'gapToReport' | 'matriculation'>,
): Recommendation {
  return {
    schoolId: schoolId(school),
    schoolName: schoolName(school),
    state: 'INSUFFICIENT_INFORMATION',
    label: STATE_LABELS.INSUFFICIENT_INFORMATION,
    reasoning,
    nextAction,
    ...base,
  }
}

/**
 * Deterministic, evidence-honest recommendation for one university.
 * Never promises admission, a reserved place or a future intake.
 */
export function recommendForSchool(school: Uni, input: OverviewInput): Recommendation {
  const todayValid = isValidIsoDate(input.today)
  const openValid = isValidIsoDate(school?.open)
  const closeValid = isValidIsoDate(school?.close)
  const window = windowState(school, input.today)
  const open = openValid ? school.open! : null
  const close = closeValid ? school.close! : null
  const report = isValidIsoDate(school?.report) ? school.report! : null
  const ord = isValidIsoDate(input.ord) ? input.ord : null
  const nsStatus = toNsStatus(input.status)
  const daysToOpen = todayValid && open ? diffDays(input.today, open) : null
  const daysToClose = todayValid && close ? diffDays(input.today, close) : null
  const gapToReport = ord && report ? diffDays(ord, report) : null
  const name = schoolName(school)
  const base = {
    schoolId: schoolId(school),
    schoolName: name,
    window,
    open,
    close,
    report,
    ord,
    daysToOpen,
    daysToClose,
    gapToReport,
    matriculation: 'unknown' as MatriculationTiming,
  }

  if (!todayValid) {
    return makeInsufficient(
      school,
      "Today's date is missing or invalid, so application windows and countdowns cannot be placed.",
      'Reload the page with a valid date before acting on this plan.',
      base,
    )
  }

  if (!school.open && close && school.resultsRelease) {
    const expired=window==='closed'
    const state=expired?'WAIT_FOR_NEXT_CYCLE':'CONFIRM_WITH_UNIVERSITY'
    return {...base,state,label:STATE_LABELS[state],
      reasoning:expired?`The application deadline was ${formatDisplayDate(close)}.`:
        `Opening depends on Singapore A-Level results release. The published deadline is ${formatDisplayDate(close)}.`,
      nextAction:expired?'Check the next cycle with admissions.':`Check the ${school.id} application portal on results day and confirm the closing time.`}
  }
  if (!openValid || !closeValid || window === 'unknown') {
    return makeInsufficient(
      school,
      `${name}'s application window dates are missing or not yet verified, so no deadline or next step can be confirmed.`,
      'Check the official admissions page and add verified application dates.',
      base,
    )
  }

  if (!nsStatus) {
    return makeInsufficient(
      school,
      'Your NS status is not recognised, so the planner cannot tell whether you are serving, awaiting enlistment or completed.',
      'Choose a valid NS status (Serving, Awaiting or Completed).',
      base,
    )
  }

  const openText = formatDisplayDate(open)
  const closeText = formatDisplayDate(close)
  const ordText = ord ? formatDisplayDate(ord) : ''
  const reportText = report ? formatDisplayDate(report) : ''

  if (nsStatus === 'Completed') {
    if (window === 'open') {
      return {
        ...base,
        state: 'APPLY_NOW',
        label: STATE_LABELS.APPLY_NOW,
        reasoning: `NS is recorded as completed and ${name}'s application window is open until ${closeText} (inclusive). Applying now keeps this intake available, subject to admission and the university's remaining requirements.`,
        nextAction: `Submit your ${name} application and any required payment by ${closeText}.`,
      }
    }
    if (window === 'upcoming') {
      return {
        ...base,
        state: 'PREPARE_FOR_NEXT_CYCLE',
        label: STATE_LABELS.PREPARE_FOR_NEXT_CYCLE,
        reasoning: `NS is recorded as completed. ${name}'s application window opens on ${openText} and closes on ${closeText}; prepare documents and payment before it opens.`,
        nextAction: `Prepare your documents and apply when ${name} opens on ${openText}.`,
      }
    }
    return {
      ...base,
      state: 'WAIT_FOR_NEXT_CYCLE',
      label: STATE_LABELS.WAIT_FOR_NEXT_CYCLE,
      reasoning: `${name}'s application window closed on ${closeText}. The next cycle's dates are not published in this plan, so do not assume an intake or deadline.`,
      nextAction: `Wait for ${name} to publish the next application window and verify it on the official site.`,
    }
  }

  if (nsStatus === 'Awaiting') {
    if (window === 'open') {
      return {
        ...base,
        state: 'CONFIRM_WITH_UNIVERSITY',
        label: STATE_LABELS.CONFIRM_WITH_UNIVERSITY,
        reasoning: `${name}'s application window is open until ${closeText}, but you are awaiting enlistment and your ORD date is not known. Do not assume you can apply before enlistment or that a place will be reserved.`,
        nextAction: `Ask ${name} whether you may apply before enlistment and how a place is reserved, before ${closeText}.`,
      }
    }
    if (window === 'upcoming') {
      return {
        ...base,
        state: 'PREPARE_FOR_NEXT_CYCLE',
        label: STATE_LABELS.PREPARE_FOR_NEXT_CYCLE,
        reasoning: `${name}'s application window opens on ${openText} and closes on ${closeText}. You are awaiting enlistment, so your service period and ORD date are still unknown; confirm whether you should apply before enlisting.`,
        nextAction: `Prepare documents and confirm ${name}'s NS deferment and reservation policy before ${openText}.`,
      }
    }
    return {
      ...base,
      state: 'WAIT_FOR_NEXT_CYCLE',
      label: STATE_LABELS.WAIT_FOR_NEXT_CYCLE,
      reasoning: `${name}'s application window closed on ${closeText}. You are still awaiting enlistment and no ORD date is assumed; next-cycle dates are not published here.`,
      nextAction: `Verify ${name}'s next application window once enlistment and service dates are known.`,
    }
  }

  // Serving
  if (!ord) {
    return makeInsufficient(
      school,
      `You are serving NS, but your ORD date is missing or invalid. ${name}'s window is ${
        window === 'open' ? `open until ${closeText}` : window === 'upcoming' ? `not open yet (opens ${openText})` : `closed (closed ${closeText})`
      }, but matriculation timing cannot be assessed without an ORD date.`,
      `Enter your ORD date from the official NS portal before relying on ${name}'s recommendation.`,
      base,
    )
  }

  if (!report) {
    if (window === 'closed') {
      return {
        ...base,
        state: 'WAIT_FOR_NEXT_CYCLE',
        label: STATE_LABELS.WAIT_FOR_NEXT_CYCLE,
        reasoning: `${name}'s application window closed on ${closeText}, and its reporting date needs confirmation. Next-cycle dates are also unpublished; no intake is promised.`,
        nextAction: `Check ${name}'s official reporting and next application dates before planning around your ${ordText} ORD.`,
      }
    }
    return {
      ...base,
      state: 'CONFIRM_WITH_UNIVERSITY',
      label: STATE_LABELS.CONFIRM_WITH_UNIVERSITY,
      reasoning: `Your ORD is ${ordText}, but we have no verified ${name} reporting date for this intake. Whether you can matriculate in this cycle or need a reserved place cannot be confirmed from dates alone.`,
      nextAction: `Ask ${name} for the published reporting date and NS reservation terms before ${
        window === 'open' ? `applying or accepting an offer (window closes ${closeText})` : `the window opens on ${openText}`
      }.`,
    }
  }

  if (gapToReport !== null && gapToReport < 0) {
    if (window === 'closed') {
      return {
        ...base,
        state: 'WAIT_FOR_NEXT_CYCLE',
        label: STATE_LABELS.WAIT_FOR_NEXT_CYCLE,
        reasoning: `${name}'s application window closed on ${closeText}, and your ORD (${ordText}) falls after the published reporting date (${reportText}). You would miss normal reporting for the ${report.slice(0,4)} intake. Check later options with admissions.`,
        nextAction: `Ask ${name} about reservation, reconfirmation and the next available intake for a ${ordText} ORD.`,
      }
    }
    return {
      ...base,
      state: 'CONFIRM_WITH_UNIVERSITY',
      label: STATE_LABELS.CONFIRM_WITH_UNIVERSITY,
      matriculation: 'after-report',
      reasoning: `Your ORD (${ordText}) falls after ${name}'s published reporting date (${reportText}) for the ${new Date(parseIsoDate(report)!).getUTCFullYear()} intake. NS completion would come too late for normal reporting, so a place is not guaranteed to carry over. Check reservation and reconfirmation before applying or accepting.`,
      nextAction: school.id==='NUS' && report==='2027-08-02' && school.sources[school.reportSource!]?.url.includes('nus.edu.sg/') ?
        `Apply by ${closeText}. If you accept an offer, follow NUS confirmation instructions and request a change of enrolment year to keep your reserved place for a later intake.` :
        `Ask ${name} whether your offer can be reserved and reconfirmed for a later intake, before ${
        window === 'open' ? `the window closes on ${closeText}` : `applying when the window opens on ${openText}`
      }.`,
    }
  }

  if (gapToReport === 0) {
    if (window === 'closed') {
      return {
        ...base,
        state: 'WAIT_FOR_NEXT_CYCLE',
        label: STATE_LABELS.WAIT_FOR_NEXT_CYCLE,
        reasoning: `${name}'s application window closed on ${closeText}. Your ORD falls on the published reporting date (${reportText}), and next-cycle dates are not published.`,
        nextAction: `Ask ${name} how same-day ORD and reporting is handled before the next cycle opens.`,
      }
    }
    return {
      ...base,
      state: 'CONFIRM_WITH_UNIVERSITY',
      label: STATE_LABELS.CONFIRM_WITH_UNIVERSITY,
      matriculation: 'same-day',
      reasoning: `Your ORD (${ordText}) is the same day as ${name}'s published reporting date (${reportText}). Do not assume you can complete NS and report to university on the same day; confirm the reporting requirement.`,
      nextAction: `Ask ${name} whether late reporting or a reserved place is available before ${
        window === 'open' ? `the window closes on ${closeText}` : `the window opens on ${openText}`
      }.`,
    }
  }

  // ORD is before the published reporting date.
  if (window === 'open') {
    return {
      ...base,
      state: 'APPLY_AND_RESERVE',
      label: STATE_LABELS.APPLY_AND_RESERVE,
      matriculation: 'before-report',
      reasoning: `You are expected to complete NS on ${ordText}, before ${name}'s published reporting date (${reportText}). You may be able to matriculate in this intake, subject to admission and the university's remaining requirements. Confirm whether the place is reserved and must be reconfirmed.`,
      nextAction: `Apply to ${name} by ${closeText} and ask how your place is reserved while you finish NS.`,
    }
  }
  if (window === 'upcoming') {
    return {
      ...base,
      state: 'PREPARE_FOR_NEXT_CYCLE',
      label: STATE_LABELS.PREPARE_FOR_NEXT_CYCLE,
      matriculation: 'before-report',
      reasoning: `${name}'s application window opens on ${openText} and closes on ${closeText}. Your ORD (${ordText}) is before the published reporting date (${reportText}), so prepare now and confirm admission and reservation requirements.`,
      nextAction: `Prepare your ${name} application and supporting documents before ${openText}.`,
    }
  }
  return {
    ...base,
    state: 'WAIT_FOR_NEXT_CYCLE',
    label: STATE_LABELS.WAIT_FOR_NEXT_CYCLE,
    matriculation: 'before-report',
    reasoning: `${name}'s application window closed on ${closeText}. Your ORD (${ordText}) is before the published reporting date (${reportText}), but next-cycle dates are not published here.`,
    nextAction: `Watch for ${name}'s next application window; do not assume an intake or deadline.`,
  }
}

function pushWarning(out: Warning[], warning: Warning) {
  out.push(warning)
}

function firstSafeSourceUrl(school: Uni): string | undefined {
  const windowUrl = getSourceUrl(school, school.windowSource)
  if (windowUrl) return windowUrl
  for (const source of getEvidence(school)) return source.url
  return undefined
}

/** Build, deduplicate and prioritise deterministic warnings. */
export function buildWarnings(schools: Uni[], input: OverviewInput): Warning[] {
  const warnings: Warning[] = []
  const todayValid = isValidIsoDate(input.today)
  const ordValid = isValidIsoDate(input.ord)
  const nsStatus = toNsStatus(input.status)
  const safeSchools = Array.isArray(schools) ? schools : []

  if (!todayValid) {
    pushWarning(warnings, {
      id: 'today-invalid',
      severity: 'important',
      title: "Today's date could not be read",
      what: 'The dashboard did not receive a valid ISO date for today.',
      why: 'Countdowns, open windows and urgency warnings cannot be calculated without it.',
      action: 'Reload the page before acting on any deadline.',
      when: 'Now',
    })
  }

  if (nsStatus === 'Serving' && !ordValid) {
    pushWarning(warnings, {
      id: 'ord-missing',
      severity: 'important',
      title: 'ORD date is missing while NS status is Serving',
      what: 'No valid ORD date was provided.',
      why: 'Matriculation timing, reservation eligibility and intake conflicts cannot be assessed without it.',
      action: 'Enter your ORD date from the official NS portal, or confirm your expected ORD with your unit.',
      when: 'Before relying on any recommendation',
    })
  }

  if (nsStatus === 'Serving' && ordValid && todayValid) {
    const passed = diffDays(input.ord, input.today)
    if (passed !== null && passed > 0) {
      pushWarning(warnings, {
        id: 'ord-passed-serving',
        severity: 'important',
        title: 'ORD date has passed while status is still Serving',
        what: `The recorded ORD (${formatDisplayDate(input.ord)}) was ${passed} day${passed === 1 ? '' : 's'} ago.`,
        why: 'Recommendations assume NS is ongoing and may understate your availability.',
        action: 'Update your NS status to Completed once ORD is confirmed.',
        when: 'Now',
      })
    }
  }

  if (nsStatus === 'Completed' && ordValid && todayValid) {
    const ahead = diffDays(input.today, input.ord)
    if (ahead !== null && ahead > 0) {
      pushWarning(warnings, {
        id: 'completed-future-ord',
        severity: 'advisory',
        title: 'ORD date is in the future while status is Completed',
        what: `The recorded ORD (${formatDisplayDate(input.ord)}) is ${ahead} day${ahead === 1 ? '' : 's'} after today's Singapore date.`,
        why: 'The status and ORD date disagree, which can make timing advice misleading.',
        action: 'Confirm your NS status and ORD date against official records.',
        when: 'Before applying',
      })
    }
  }

  if (nsStatus === 'Awaiting') {
    pushWarning(warnings, {
      id: 'awaiting-enlistment',
      severity: 'advisory',
      title: 'Awaiting enlistment: ORD cannot be assumed',
      what: 'Your NS status is Awaiting, so no reliable ORD date is available yet.',
      why: 'Matriculation timing and reservation terms depend on when you serve.',
      action: 'Check each university’s NS reservation policy and confirm your ORD once enlisted.',
      when: 'Before applying or accepting an offer',
    })
  }

  const openIds: string[] = []

  for (const school of safeSchools) {
    if (!school) continue
    const id = schoolId(school)
    const name = schoolName(school)
    const openValid = isValidIsoDate(school.open)
    const closeValid = isValidIsoDate(school.close)
    const window = windowState(school, input.today)
    const windowUrl = getSourceUrl(school,school.windowSource) ?? firstSafeSourceUrl(school)
    const report = isValidIsoDate(school.report) ? school.report : null
    const reportUrl = getSourceUrl(school, school.reportSource) ?? windowUrl
    const open = openValid ? school.open! : null
    const close = closeValid ? school.close! : null
    const ord = ordValid ? input.ord : null

    if ((!openValid && !school.resultsRelease) || !closeValid || (open && close && open>close)) {
      if (todayValid) {
        pushWarning(warnings, {
          id: `${id}:dates`,
          severity: 'important',
          title: `${id} application dates are not fully verified`,
          what: `${name}'s application window is missing, invalid or reversed.`,
          why: 'Deadline, urgency and next-step advice cannot be confirmed without verified dates.',
          action: 'Check the official admissions page before planning around this university.',
          when: 'Before applying',
          schoolId: id,
          url: windowUrl,
        })
      }
    } else {
      if (window === 'open') openIds.push(id)

      const length = open ? diffDays(open, close!) : null
      if (length !== null && length >= 0 && length <= 21) {
        pushWarning(warnings, {
          id: `${id}:short-window`,
          severity: 'advisory',
          title: `${id} has a short application window (${length + 1} days)`,
          what: `${name}'s application window runs from ${formatDisplayDate(open!)} to ${formatDisplayDate(close!)}.`,
          why: 'Short windows leave little room for documents, payments and corrections.',
          action: 'Prepare documents and payment before the window opens.',
          when: `Opens ${formatDisplayDate(open!)}`,
          schoolId: id,
          url: windowUrl,
        })
      }

      const daysToClose = todayValid ? diffDays(input.today, close!) : null
      if (daysToClose !== null && daysToClose >= 0) {
        const when = `${formatDisplayDate(close!)} (${daysToClose === 0 ? 'today' : daysToClose === 1 ? 'tomorrow' : `${daysToClose} days left`})`
        if (daysToClose <= 1) {
          pushWarning(warnings, {
            id: `${id}:deadline-24h`,
            severity: 'critical',
            title: `${id} closes ${daysToClose === 0 ? 'today' : 'tomorrow'}`,
            what: `${name}'s application window closes on ${formatDisplayDate(close!)} (inclusive).`,
            why: 'Late or incomplete submissions and unpaid fees may not be accepted.',
            action: `Submit the application and required payment by ${formatDisplayDate(close!)}; do not wait for the final day.`,
            when,
            schoolId: id,
            url: windowUrl,
          })
        } else if (daysToClose <= 3) {
          pushWarning(warnings, {
            id: `${id}:deadline-72h`,
            severity: 'important',
            title: `${id} closes in ${daysToClose} days`,
            what: `${name}'s application window closes on ${formatDisplayDate(close!)} (inclusive).`,
            why: 'Payment and document checks can take time, and the deadline is not extended for incomplete applications.',
            action: 'Finish and submit the application, documents and fee now.',
            when,
            schoolId: id,
            url: windowUrl,
          })
        } else if (daysToClose <= 7) {
          pushWarning(warnings, {
            id: `${id}:deadline-7d`,
            severity: 'important',
            title: `${id} closes within 7 days`,
            what: `${name}'s application window closes on ${formatDisplayDate(close!)} (inclusive).`,
            why: 'Leave time to resolve document and payment issues.',
            action: 'Complete the application and supporting documents before the closing date.',
            when,
            schoolId: id,
            url: windowUrl,
          })
        }
      }
    }

    if (nsStatus === 'Serving' && !report && todayValid) {
      pushWarning(warnings, {
        id: `${id}:report-unpublished`,
        severity: 'advisory',
        title: `${id} reporting date is not published`,
        what: `${name} has no verified reporting or matriculation date in this plan.`,
        why: 'Without it, whether your ORD falls before reporting cannot be confirmed.',
        action: 'Check the official academic calendar or admissions page before assuming an intake.',
        when: 'Before accepting an offer',
        schoolId: id,
        url: reportUrl,
      })
    }

    if (nsStatus === 'Serving' && report && ord) {
      const gap = diffDays(ord, report)
      if (gap !== null && gap < 0) {
        pushWarning(warnings, {
          id: `${id}:ord-after-report`,
          severity: 'important',
          title: `ORD falls after ${id}'s published reporting date`,
          what: `Your ORD (${formatDisplayDate(ord)}) is after the published reporting date (${formatDisplayDate(report)}) for the ${new Date(parseIsoDate(report)!).getUTCFullYear()} intake.`,
          why: `Your ${formatDisplayDate(ord)} ORD conflicts with normal reporting for the ${report.slice(0,4)} intake. Check whether you can keep an accepted place.`,
          action: `Ask ${id} about reservation, reconfirmation and the next available intake before applying or accepting an offer.`,
          when: window === 'open' ? `Before the window closes on ${formatDisplayDate(close!)}` : 'Before applying or accepting an offer',
          schoolId: id,
          url: reportUrl,
        })
      } else if (gap === 0) {
        pushWarning(warnings, {
          id: `${id}:ord-equal-report`,
          severity: 'important',
          title: `ORD falls on ${id}'s reporting day`,
          what: `Your ORD (${formatDisplayDate(ord)}) is the same day as ${name}'s published reporting date (${formatDisplayDate(report)}).`,
          why: 'Same-day completion of NS and university reporting is not guaranteed.',
          action: `Ask ${id} whether late reporting or a reserved place is available before ${
            window === 'open' && close ? `the window closes on ${formatDisplayDate(close)}` : 'applying'
          }.`,
          when: window === 'open' && close ? `Before ${formatDisplayDate(close)}` : 'Before reporting',
          schoolId: id,
          url: reportUrl,
        })
      }
    }

    if (todayValid && Array.isArray(school.sources)) {
      const checkDates = school.sources
        .map((source) => source?.checked)
        .filter((checked): checked is string => isValidIsoDate(checked))
      if (checkDates.length > 0) {
        const mostRecent = checkDates.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))[0]
        const age = diffDays(mostRecent, input.today)
        if (age !== null && age > 180) {
          pushWarning(warnings, {
            id: `${id}:stale`,
            severity: 'advisory',
            title: `${id} sources were last checked over 6 months ago`,
            what: `The most recent recorded check date is ${formatDisplayDate(mostRecent)}.`,
            why: 'Admission dates, fees and NS policies can change between cycles.',
            action: 'Re-open the official source and verify the dates before acting.',
            when: 'Now',
            schoolId: id,
            url: windowUrl,
          })
        }
      }
    }
  }

  if (openIds.length >= 2) {
    pushWarning(warnings, {
      id: 'overlap-windows',
      severity: 'advisory',
      title: `${openIds.length} application windows overlap right now`,
      what: `${openIds.join(', ')} are open at the same time.`,
      why: 'Fees, documents and acceptance deadlines can collide during overlapping windows.',
      action: 'Prioritise by closing date and check each university’s payment and document deadlines.',
      when: 'Before the earliest closing date',
    })
  }

  return dedupeWarnings(warnings)
}

/** Remove duplicate warning IDs, keeping the highest severity, then sort. */
export function dedupeWarnings(warnings: Warning[]): Warning[] {
  const byId = new Map<string, Warning>()
  for (const warning of Array.isArray(warnings) ? warnings : []) {
    if (!warning || typeof warning.id !== 'string' || warning.id === '') continue
    if (!(warning.severity in SEVERITY_RANK)) continue
    const previous = byId.get(warning.id)
    if (!previous || SEVERITY_RANK[warning.severity] > SEVERITY_RANK[previous.severity]) {
      byId.set(warning.id, warning)
    }
  }
  return [...byId.values()].sort((a, b) => {
    const diff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]
    return diff
  })
}

export function ordCountdown(status: string, ord: string, today: string): OrdCountdown {
  const nsStatus = toNsStatus(status)
  const ordValid = isValidIsoDate(ord)
  if (nsStatus === 'Completed') {
    return {
      label: 'NS completed',
      detail: ordValid ? `ORD ${formatDisplayDate(ord)}` : 'ORD date not provided',
      phase: 'completed',
    }
  }
  if (nsStatus === 'Awaiting') {
    return {
      label: 'Awaiting enlistment',
      detail: ordValid ? `Recorded ORD ${formatDisplayDate(ord)} — verify after enlistment` : 'ORD date is unknown until enlistment',
      phase: 'awaiting',
    }
  }
  if (nsStatus !== 'Serving') {
    return { label: 'NS status not recognised', detail: 'Choose Serving, Awaiting or Completed', phase: 'unknown' }
  }
  if (!ordValid) {
    return { label: 'ORD date missing', detail: 'Add your ORD date to count down', phase: 'unknown' }
  }
  if (!isValidIsoDate(today)) {
    return { label: 'Date unavailable', detail: `ORD ${formatDisplayDate(ord)}`, phase: 'unknown' }
  }
  const days = diffDays(today, ord)
  if (days === null) {
    return { label: 'Date unavailable', detail: `ORD ${formatDisplayDate(ord)}`, phase: 'unknown' }
  }
  if (days > 0) {
    return {
      label: `${days} day${days === 1 ? '' : 's'} until ORD`,
      detail: `ORD ${formatDisplayDate(ord)}`,
      phase: 'until',
    }
  }
  if (days === 0) {
    return { label: 'ORD is today', detail: formatDisplayDate(ord), phase: 'today' }
  }
  return {
    label: `ORD passed ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago`,
    detail: `Recorded ORD ${formatDisplayDate(ord)}`,
    phase: 'passed',
  }
}

/** Published dates only: application windows, reporting dates and the user's ORD. */
export function buildCalendarEvents(schools: Uni[], input: OverviewInput): CalendarEvent[] {
  const events: CalendarEvent[] = []
  const seen = new Set<string>()
  const add = (event: CalendarEvent) => {
    if (seen.has(event.id)) return
    seen.add(event.id)
    events.push(event)
  }

  for (const school of Array.isArray(schools) ? schools : []) {
    if (!school) continue
    const id = schoolId(school)
    const windowUrl = getSourceUrl(school,school.windowSource) ?? firstSafeSourceUrl(school)
    if (isValidIsoDate(school.open) && isValidIsoDate(school.close) && school.open <= school.close) {
      add({
        id: `${id.toLowerCase()}-application-window-${school.open}`,
        title: `${id} application window (closes ${formatDisplayDate(school.close)})`,
        start: school.open,
        end: school.close,
        url: windowUrl,
      })
    }
    if(!school.open && school.resultsRelease && isValidIsoDate(school.close))add({
      id:`${id.toLowerCase()}-deadline-${school.close}`, title:`${id} application deadline`,
      start:school.close,url:windowUrl
    })
    if (isValidIsoDate(school.report)) {
      add({
        id: `${id.toLowerCase()}-reporting-${school.report}`,
        title: `${id} reporting date (published)`,
        start: school.report,
        end: school.report,
        url: getSourceUrl(school, school.reportSource) ?? windowUrl,
      })
    }
  }

  if (isValidIsoDate(input.ord)) {
    add({
      id: 'ord-national-service',
      title: 'ORD (National Service)',
      start: input.ord,
      end: input.ord,
    })
  }
  return events
}

/** Multi-year timeline with application bars clipped per calendar year. */
export function buildTimeline(schools: Uni[], input: OverviewInput): TimelineYear[] {
  const safeSchools = (Array.isArray(schools) ? schools : []).filter(Boolean)
  const dates: string[] = []
  const addDate = (value: unknown) => {
    if (isValidIsoDate(value)) dates.push(value)
  }
  addDate(input.today)
  addDate(input.ord)
  for (const school of safeSchools) {
    addDate(school.open)
    addDate(school.close)
    addDate(school.report)
  }
  if (dates.length === 0) return []

  const years = dates.map((d) => Number(d.slice(0, 4)))
  const minYear = Math.min(...years)
  const maxYear = Math.max(...years)
  const timeline: TimelineYear[] = []

  for (let year = minYear; year <= maxYear; year += 1) {
    const yearStart = `${year}-01-01`
    const yearEnd = `${year}-12-31`
    const days = (diffDays(yearStart, yearEnd) ?? 0) + 1
    const bars: TimelineBar[] = []
    const milestones: TimelineMarker[] = []
    const pct = (date: string) => {
      const offset = diffDays(yearStart, date)
      return offset === null ? 0 : Math.max(0, Math.min(100, (offset / days) * 100))
    }

    for (const school of safeSchools) {
      const id = schoolId(school)
      const {open,close}=school
      if (isValidIsoDate(open) && isValidIsoDate(close) && open<=close && close>=yearStart && open<=yearEnd) {
      const clipStart = open < yearStart ? yearStart : open
      const clipEnd = close > yearEnd ? yearEnd : close
      const startOffset = diffDays(yearStart, clipStart) ?? 0
      const endOffset = diffDays(yearStart, clipEnd) ?? startOffset
      const left = Math.max(0, Math.min(100, (startOffset / days) * 100))
      const right = Math.max(left, Math.min(100, ((endOffset + 1) / days) * 100))
      bars.push({
        key: `${id}:window:${year}`,
        schoolId: id,
        start: clipStart,
        end: clipEnd,
        left,
        width: Math.max(0, right - left),
        state: windowState(school, input.today),
        clippedStart: open < yearStart,
        clippedEnd: close > yearEnd,
        url: getSourceUrl(school, school.windowSource) ?? firstSafeSourceUrl(school),
      })

      }
      const yearNum = Number(yearStart.slice(0, 4))
      const reportYear = isValidIsoDate(school.report) ? Number(school.report.slice(0, 4)) : null
      if (isValidIsoDate(close) && Number(close.slice(0, 4)) === yearNum) {
        milestones.push({
          key: `${id}:deadline:${close}`,
          kind: 'deadline',
          schoolId: id,
          label: `${id} application deadline`,
          date: close,
          left: pct(close),
          daysFromToday: isValidIsoDate(input.today) ? diffDays(input.today, close) : null,
        })
      }
      if (isValidIsoDate(school.report) && reportYear === yearNum) {
        milestones.push({
          key: `${id}:report:${school.report}`,
          kind: 'report',
          schoolId: id,
          label: `${id} reporting date (published)`,
          date: school.report,
          left: pct(school.report),
          daysFromToday: isValidIsoDate(input.today) ? diffDays(input.today, school.report) : null,
        })
      }
    }

    if (isValidIsoDate(input.ord) && Number(input.ord.slice(0, 4)) === year) {
      milestones.push({
        key: `ord:${input.ord}`,
        kind: 'ord',
        label: 'ORD (National Service)',
        date: input.ord,
        left: pct(input.ord),
        daysFromToday: isValidIsoDate(input.today) ? diffDays(input.today, input.ord) : null,
      })
    }

    const kindOrder: Record<TimelineMarker['kind'], number> = { deadline: 0, report: 1, ord: 2 }
    milestones.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1
      const kindDiff = kindOrder[a.kind] - kindOrder[b.kind]
      return kindDiff !== 0 ? kindDiff : a.key.localeCompare(b.key)
    })
    bars.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))

    timeline.push({
      year,
      start: yearStart,
      end: yearEnd,
      days,
      bars,
      milestones,
      todayLeft: isValidIsoDate(input.today) && Number(input.today.slice(0, 4)) === year ? pct(input.today) : null,
    })
  }
  return timeline
}

/** Compare the current plan with "what if NS ends on this date?". */
export function simulateOrd(schools: Uni[], input: OverviewInput, whatIfOrd: string): Simulation {
  if (!isValidIsoDate(whatIfOrd)) {
    return {
      whatIfOrd,
      valid: false,
      items: [],
      changedCount: 0,
      conflicts: 0,
      summary: 'Enter a valid ORD date (YYYY-MM-DD) to compare a scenario.',
    }
  }
  const safeSchools = (Array.isArray(schools) ? schools : []).filter(Boolean)
  const items: SimulationItem[] = safeSchools.map((school) => {
    const base = recommendForSchool(school, input)
    const whatIf = recommendForSchool(school, { ...input, status: 'Serving', ord: whatIfOrd })
    const report = isValidIsoDate(school.report) ? school.report : null
    return {
      schoolId: base.schoolId,
      schoolName: base.schoolName,
      baseState: base.state,
      whatIfState: whatIf.state,
      baseLabel: base.label,
      whatIfLabel: whatIf.label,
      whatIfReasoning: whatIf.reasoning,
      whatIfNextAction: whatIf.nextAction,
      changed: base.state !== whatIf.state,
      report,
      gapToReport: report ? diffDays(whatIfOrd, report) : null,
      whatIfWindow: whatIf.window,
    }
  })
  const changedCount = items.filter((item) => item.changed).length
  const conflicts = items.filter((item) => item.gapToReport !== null && item.gapToReport <= 0).length
  const summary =
    items.length === 0
      ? 'No universities selected to compare.'
      : changedCount === 0
        ? items.length === 1
          ? `The recommendation stays the same with ORD on ${formatDisplayDate(whatIfOrd)}.`
          : `All ${items.length} recommendations stay the same with ORD on ${formatDisplayDate(whatIfOrd)}.`
        : `${changedCount} of ${items.length} ${items.length===1?'recommendation changes':'recommendations change'} with ORD on ${formatDisplayDate(whatIfOrd)}.`
  return { whatIfOrd, valid: true, items, changedCount, conflicts, summary }
}

export function defaultTimelineYear(timeline: TimelineYear[], today: string): number | null {
  if (timeline.length === 0) return null
  if (isValidIsoDate(today)) {
    const todayYear = Number(today.slice(0, 4))
    const exact = timeline.find((entry) => entry.year === todayYear)
    if (exact) return exact.year
    const upcoming = timeline.find((entry) => entry.year > todayYear)
    if (upcoming) return upcoming.year
  }
  return timeline[timeline.length - 1].year
}

export function buildOverview(schools: Uni[], input: OverviewInput): OverviewModel {
  const safeSchools = (Array.isArray(schools) ? schools : []).filter(Boolean)
  const todayValid = isValidIsoDate(input.today)
  const ordValid = isValidIsoDate(input.ord)
  const nsStatus = toNsStatus(input.status)
  const daysToOrd = todayValid && ordValid ? diffDays(input.today, input.ord) : null
  const recommendations = safeSchools.map((school) => recommendForSchool(school, input))
  const warnings = buildWarnings(safeSchools, input)
  const events = buildCalendarEvents(safeSchools, input)
  const timeline = buildTimeline(safeSchools, input)

  const counts = Object.fromEntries(RECOMMENDATION_STATES.map((state) => [state, 0])) as Record<RecommendationState, number>
  for (const recommendation of recommendations) counts[recommendation.state] += 1

  const ranked = recommendations
    .map((recommendation, index) => ({ recommendation, index }))
    .sort((a, b) => {
      const pr = STATE_PRIORITY[a.recommendation.state] - STATE_PRIORITY[b.recommendation.state]
      if (pr !== 0) return pr
      const aDays = a.recommendation.daysToClose
      const bDays = b.recommendation.daysToClose
      const aRank = aDays !== null && aDays >= 0 ? aDays : Number.MAX_SAFE_INTEGER
      const bRank = bDays !== null && bDays >= 0 ? bDays : Number.MAX_SAFE_INTEGER
      if (aRank !== bRank) return aRank - bRank
      return a.index - b.index
    })
  const top = ranked.length > 0 ? ranked[0].recommendation : null

  let nextDeadline: NextDeadline | null = null
  if (todayValid) {
    for (const school of safeSchools) {
      if (!isValidIsoDate(school.close)) continue
      const days = diffDays(input.today, school.close)
      if (days === null || days < 0) continue
      if (!nextDeadline || days < (nextDeadline.days ?? Number.MAX_SAFE_INTEGER)) {
        nextDeadline = {
          schoolId: schoolId(school),
          schoolName: schoolName(school),
          date: school.close,
          days,
        }
      }
    }
  }

  return {
    today: input.today,
    todayValid,
    ord: input.ord,
    ordValid,
    status: input.status,
    nsStatus,
    daysToOrd,
    ordCountdown: ordCountdown(input.status, input.ord, input.today),
    recommendations,
    warnings,
    events,
    timeline,
    top,
    nextDeadline,
    counts,
  }
}

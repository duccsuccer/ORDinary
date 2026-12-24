// Pure, deterministic NS planning engine for the overview dashboard.
// No React, DOM, storage or network access. Dates are ISO YYYY-MM-DD
// interpreted as calendar days in Singapore (UTC arithmetic, no DST).

import { formatCount } from '../../lib/format'
import type { Uni } from '../../lib/types'
import type { CalendarEvent } from '../../lib/export'

import { applicationWindow, diffDays, formatDisplayDate, isValidIsoDate } from '../../lib/dates'
import { normalizeEvents, safeHttpUrl } from '../../lib/export'
export { addDaysIso, diffDays, formatDisplayDate, isValidIsoDate, parseIsoDate, shiftMonthsIso } from '../../lib/dates'

export const NS_STATUSES = ['Serving', 'Awaiting', 'Completed'] as const
export type NSStatus = (typeof NS_STATUSES)[number]

export const RECOMMENDATION_STATES = ['APPLY_NOW', 'APPLY_AND_RESERVE', 'PREPARE_FOR_NEXT_CYCLE', 'WAIT_FOR_NEXT_CYCLE',
  'CONFIRM_WITH_UNIVERSITY', 'INSUFFICIENT_INFORMATION'] as const
export type RecommendationState = (typeof RECOMMENDATION_STATES)[number]

export type WindowState = 'open' | 'upcoming' | 'closed' | 'unknown'
export type Severity = 'critical' | 'important' | 'advisory' | 'info'
export type MatriculationTiming = 'before-report' | 'same-day' | 'after-report' | 'unknown'

export type OverviewInput = { ord: string; status: string; today: string }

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

export type EvidenceFact = Uni['facts'][number] & { url?: string }
export type EvidenceSource = Uni['sources'][number]

export type OrdCountdown = {
  label: string
  detail: string
  phase: 'until' | 'today' | 'passed' | 'completed' | 'awaiting' | 'unknown'
}

export type NextDeadline = { schoolId: string; schoolName: string; date: string; days: number | null }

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

export type OverviewModel = ReturnType<typeof buildOverview>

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

const SEVERITY_RANK: Record<Severity, number> = { critical: 4, important: 3, advisory: 2, info: 1 }

const NS_FACT_RE = /national service|\bns\b|nsmen|\bord\b|reserv|matriculat|disruption|defer|enlist|reporting|returning|full[- ]time ns/i

export function formatDateRange(start: string | null | undefined, end: string | null | undefined): string {
  if (isValidIsoDate(start) && isValidIsoDate(end)) {
    return start === end ? formatDisplayDate(start) : `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`
  }
  if (isValidIsoDate(start)) return `Opens ${formatDisplayDate(start)}`
  if (isValidIsoDate(end)) return `Closes ${formatDisplayDate(end)}`
  return 'Dates not published'
}

export function isSafeHttpUrl(value: unknown): value is string {
  return safeHttpUrl(value) !== null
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
  return getAllFacts(school).filter(fact => NS_FACT_RE.test(fact.label) || NS_FACT_RE.test(fact.text))
}

export function getAllFacts(school: Uni): EvidenceFact[] {
  if (!school || !Array.isArray(school.facts)) return []
  const out: EvidenceFact[] = []
  for (const fact of school.facts) {
    if (!fact || typeof fact.label !== 'string' || typeof fact.text !== 'string') continue
    out.push({ label: fact.label, text: fact.text, source: fact.source, url: getSourceUrl(school, fact.source) })
  }
  return out
}

export function windowState(school: Uni, today: string): WindowState {
  const { open, close } = applicationWindow(school)
  if (!close || !isValidIsoDate(today)) return 'unknown'
  if (today > close) return 'closed'
  if (!open) return 'unknown'
  return today < open ? 'upcoming' : 'open'
}

function schoolName(school: Uni): string {
  return typeof school?.name === 'string' && school.name.trim() !== '' ? school.name : String(school?.id ?? 'University')
}

function schoolId(school: Uni): string {
  return typeof school?.id === 'string' && school.id.trim() !== '' ? school.id : 'UNI'
}

/**
 * Deterministic, evidence-honest recommendation for one university.
 * Never promises admission, a reserved place or a future intake.
 */
export function recommendForSchool(school: Uni, input: OverviewInput): Recommendation {
  const todayValid = isValidIsoDate(input.today)
  const { open, close } = applicationWindow(school)
  const window = windowState(school, input.today)
  const report = isValidIsoDate(school?.report) ? school.report! : null
  const ord = isValidIsoDate(input.ord) ? input.ord : null
  const nsStatus = toNsStatus(input.status)
  const daysToOpen = todayValid && open ? diffDays(input.today, open) : null
  const daysToClose = todayValid && close ? diffDays(input.today, close) : null
  const gapToReport = ord && report ? diffDays(ord, report) : null
  const name = schoolName(school)

  function recommend(state: RecommendationState, reasoning: string, nextAction: string,
    matriculation: MatriculationTiming = 'unknown'): Recommendation {
    return {
      schoolId: schoolId(school), schoolName: name, state, label: STATE_LABELS[state], reasoning, nextAction,
      window, open, close, report, ord, daysToOpen, daysToClose, gapToReport, matriculation,
    }
  }

  if (!todayValid) {
    return recommend('INSUFFICIENT_INFORMATION',
      "Today's date is missing or invalid, so application windows and countdowns cannot be placed.",
      'Reload the page with a valid date before acting on this plan.',
    )
  }

  if (!nsStatus) {
    return recommend('INSUFFICIENT_INFORMATION',
      'Your NS status is not recognised, so the planner cannot tell whether you are serving, awaiting enlistment or completed.',
      'Choose a valid NS status (Serving, Awaiting or Completed).',
    )
  }

  if (window === 'open' && (
    (nsStatus === 'Completed' && input.ord && (!ord || ord > input.today)) ||
    (nsStatus === 'Serving' && ord && ord <= input.today)
  )) {
    return recommend('INSUFFICIENT_INFORMATION',
      'Your NS status and ORD date disagree, so the planner cannot confirm how service affects this application.',
      'Check your ORD date and NS status before relying on this recommendation.')
  }

  if (!open && close) {
    if (window === 'closed') return recommend('WAIT_FOR_NEXT_CYCLE',
      `The application deadline was ${formatDisplayDate(close)}.`,
      'Check the next cycle with admissions.')
    return recommend('CONFIRM_WITH_UNIVERSITY',
      `Opening depends on Singapore A-Level results release. The published deadline is ${formatDisplayDate(close)}.`,
      `Check the ${school.id} application portal on results day and confirm the closing time.`)
  }
  if (!open || !close || window === 'unknown') {
    return recommend('INSUFFICIENT_INFORMATION',
      `${name}'s application window dates are missing or not yet verified, so no deadline or next step can be confirmed.`,
      'Check the official admissions page and add verified application dates.',
    )
  }

  const openText = formatDisplayDate(open)
  const closeText = formatDisplayDate(close)
  const ordText = ord ? formatDisplayDate(ord) : ''
  const reportText = report ? formatDisplayDate(report) : ''

  if (nsStatus === 'Completed') {
    if (window === 'open') {
      return recommend('APPLY_NOW',
        `NS is recorded as completed and ${name}'s application window is open until ${closeText} (inclusive). Applying now keeps this intake available, subject to admission and the university's remaining requirements.`,
        `Submit your ${name} application and any required payment by ${closeText}.`)
    }
    if (window === 'upcoming') {
      return recommend('PREPARE_FOR_NEXT_CYCLE',
        `NS is recorded as completed. ${name}'s application window opens on ${openText} and closes on ${closeText}; prepare documents and payment before it opens.`,
        `Prepare your documents and apply when ${name} opens on ${openText}.`)
    }
    return recommend('WAIT_FOR_NEXT_CYCLE',
      `${name}'s application window closed on ${closeText}. The next cycle's dates are not published in this plan, so do not assume an intake or deadline.`,
      `Wait for ${name} to publish the next application window and verify it on the official site.`)
  }

  if (nsStatus === 'Awaiting') {
    if (window === 'open') {
      return recommend('CONFIRM_WITH_UNIVERSITY',
        `${name}'s application window is open until ${closeText}, but you are awaiting enlistment and your ORD date is not known. Do not assume you can apply before enlistment or that a place will be reserved.`,
        `Ask ${name} whether you may apply before enlistment and how a place is reserved, before ${closeText}.`)
    }
    if (window === 'upcoming') {
      return recommend('PREPARE_FOR_NEXT_CYCLE',
        `${name}'s application window opens on ${openText} and closes on ${closeText}. You are awaiting enlistment, so your service period and ORD date are still unknown; confirm whether you should apply before enlisting.`,
        `Prepare documents and confirm ${name}'s NS deferment and reservation policy before ${openText}.`)
    }
    return recommend('WAIT_FOR_NEXT_CYCLE',
      `${name}'s application window closed on ${closeText}. You are still awaiting enlistment and no ORD date is assumed; next-cycle dates are not published here.`,
      `Verify ${name}'s next application window once enlistment and service dates are known.`)
  }

  // Serving
  if (!ord) {
    return recommend('INSUFFICIENT_INFORMATION',
      `You are serving NS, but your ORD date is missing or invalid. ${name}'s window is ${
        window === 'open' ? `open until ${closeText}` : window === 'upcoming' ? `not open yet (opens ${openText})` : `closed (closed ${closeText})`
      }, but matriculation timing cannot be assessed without an ORD date.`,
      `Enter your ORD date from the official NS portal before relying on ${name}'s recommendation.`,
    )
  }

  if (!report) {
    if (window === 'closed') {
      return recommend('WAIT_FOR_NEXT_CYCLE',
        `${name}'s application window closed on ${closeText}, and its reporting date needs confirmation. Next-cycle dates are also unpublished; no intake is promised.`,
        `Check ${name}'s official reporting and next application dates before planning around your ${ordText} ORD.`)
    }
    return recommend('CONFIRM_WITH_UNIVERSITY',
      `Your ORD is ${ordText}, but we have no verified ${name} reporting date for this intake. Whether you can matriculate in this cycle or need a reserved place cannot be confirmed from dates alone.`,
      `Ask ${name} for the published reporting date and NS reservation terms before ${
        window === 'open' ? `applying or accepting an offer (window closes ${closeText})` : `the window opens on ${openText}`
      }.`)
  }

  if (gapToReport !== null && gapToReport < 0) {
    if (window === 'closed') {
      return recommend('WAIT_FOR_NEXT_CYCLE',
        `${name}'s application window closed on ${closeText}, and your ORD (${ordText}) falls after the published reporting date (${reportText}). You would miss normal reporting for the ${report.slice(0,4)} intake. Check later options with admissions.`,
        `Ask ${name} about reservation, reconfirmation and the next available intake for a ${ordText} ORD.`)
    }
    return recommend('CONFIRM_WITH_UNIVERSITY',
      `Your ORD (${ordText}) falls after ${name}'s published reporting date (${reportText}) for the ${report.slice(0, 4)} intake. NS completion would come too late for normal reporting, so a place is not guaranteed to carry over. Check reservation and reconfirmation before applying or accepting.`,
      school.id === 'NUS' && report === '2027-08-02' && isNusPolicy(school) ?
        `Apply by ${closeText}. If you accept an offer, follow NUS confirmation instructions and request a change of enrolment year to keep your reserved place for a later intake.` :
        `Ask ${name} whether your offer can be reserved and reconfirmed for a later intake, before ${
        window === 'open' ? `the window closes on ${closeText}` : `applying when the window opens on ${openText}`
      }.`, 'after-report')
  }

  if (gapToReport === 0) {
    if (window === 'closed') {
      return recommend('WAIT_FOR_NEXT_CYCLE',
        `${name}'s application window closed on ${closeText}. Your ORD falls on the published reporting date (${reportText}), and next-cycle dates are not published.`,
        `Ask ${name} how same-day ORD and reporting is handled before the next cycle opens.`)
    }
    return recommend('CONFIRM_WITH_UNIVERSITY',
      `Your ORD (${ordText}) is the same day as ${name}'s published reporting date (${reportText}). Do not assume you can complete NS and report to university on the same day; confirm the reporting requirement.`,
      `Ask ${name} whether late reporting or a reserved place is available before ${
        window === 'open' ? `the window closes on ${closeText}` : `the window opens on ${openText}`
      }.`, 'same-day')
  }

  // ORD is before the published reporting date.
  if (window === 'open') {
    return recommend('APPLY_AND_RESERVE',
      `You are expected to complete NS on ${ordText}, before ${name}'s published reporting date (${reportText}). You may be able to matriculate in this intake, subject to admission and the university's remaining requirements. Confirm whether the place is reserved and must be reconfirmed.`,
      `Apply to ${name} by ${closeText} and ask how your place is reserved while you finish NS.`, 'before-report')
  }
  if (window === 'upcoming') {
    return recommend('PREPARE_FOR_NEXT_CYCLE',
      `${name}'s application window opens on ${openText} and closes on ${closeText}. Your ORD (${ordText}) is before the published reporting date (${reportText}), so prepare now and confirm admission and reservation requirements.`,
      `Prepare your ${name} application and supporting documents before ${openText}.`, 'before-report')
  }
  return recommend('WAIT_FOR_NEXT_CYCLE',
    `${name}'s application window closed on ${closeText}. Your ORD (${ordText}) is before the published reporting date (${reportText}), but next-cycle dates are not published here.`,
    `Watch for ${name}'s next application window; do not assume an intake or deadline.`, 'before-report')
}

function isNusPolicy(school: Uni) {
  const url = getSourceUrl(school, school.reportSource)
  return !!url && /(^|\.)nus\.edu\.sg$/.test(new URL(url).hostname)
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
    warnings.push({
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
    warnings.push({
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
      warnings.push({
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
      warnings.push({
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
    warnings.push({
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
    const { open, close } = applicationWindow(school)
    const window = windowState(school, input.today)
    const windowUrl = firstSafeSourceUrl(school)
    const report = isValidIsoDate(school.report) ? school.report : null
    const reportUrl = getSourceUrl(school, school.reportSource) ?? windowUrl
    const ord = ordValid ? input.ord : null

    if (!close) {
      if (todayValid) {
        warnings.push({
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
      if (length !== null && length >= 0 && length < 21 && (window === 'open' || window === 'upcoming')) {
        warnings.push({
          id: `${id}:short-window`,
          severity: 'advisory',
          title: `${id} has a short application window (${formatCount(length + 1, 'day')})`,
          what: `${name}'s application window runs from ${formatDisplayDate(open!)} to ${formatDisplayDate(close!)}.`,
          why: 'Short windows leave little room for documents, payments and corrections.',
          action: window === 'open' ? 'Check your documents and payment before the deadline.' : 'Prepare documents and payment before the window opens.',
          when: window === 'open' ? `Closes ${formatDisplayDate(close)}` : `Opens ${formatDisplayDate(open)}`,
          schoolId: id,
          url: windowUrl,
        })
      }

      const daysToClose = todayValid ? diffDays(input.today, close!) : null
      if (daysToClose !== null && daysToClose >= 0 && daysToClose <= 7) {
        const end = formatDisplayDate(close)
        const urgent = daysToClose <= 1
        const soon = daysToClose <= 3
        const remaining = daysToClose === 0 ? 'today' : daysToClose === 1 ? 'tomorrow' : `${daysToClose} days left`
        warnings.push({
          id: `${id}:deadline-${urgent ? '24h' : soon ? '72h' : '7d'}`,
          severity: urgent ? 'critical' : 'important',
          title: `${id} closes ${urgent ? remaining : soon ? `in ${daysToClose} days` : 'within 7 days'}`,
          what: `${name}'s application window closes on ${end} (inclusive).`,
          why: urgent ? 'Late or incomplete submissions and unpaid fees may not be accepted.'
            : soon ? 'Payment and document checks can take time, and the deadline is not extended for incomplete applications.'
            : 'Leave time to resolve document and payment issues.',
          action: urgent ? `Submit the application and required payment by ${end}; do not wait for the final day.`
            : soon ? 'Finish and submit the application, documents and fee now.'
            : 'Complete the application and supporting documents before the closing date.',
          when: `${end} (${remaining})`, schoolId: id, url: windowUrl,
        })
      }
    }

    if (nsStatus === 'Serving' && !report && todayValid) {
      warnings.push({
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
        warnings.push({
          id: `${id}:ord-after-report`,
          severity: 'important',
          title: `ORD falls after ${id}'s published reporting date`,
          what: `Your ORD (${formatDisplayDate(ord)}) is after the published reporting date (${formatDisplayDate(report)}) for the ${report.slice(0, 4)} intake.`,
          why: `Your ${formatDisplayDate(ord)} ORD conflicts with normal reporting for the ${report.slice(0,4)} intake. Check whether you can keep an accepted place.`,
          action: `Ask ${id} about reservation, reconfirmation and the next available intake before applying or accepting an offer.`,
          when: window === 'open' ? `Before the window closes on ${formatDisplayDate(close!)}` : 'Before applying or accepting an offer',
          schoolId: id,
          url: reportUrl,
        })
      } else if (gap === 0) {
        warnings.push({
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
      const stale = school.sources.find(source => {
        if (!source || !isValidIsoDate(source.checked)) return false
        return (diffDays(source.checked, input.today) ?? 0) > 180
      })
      if (stale) {
        warnings.push({
          id: `${id}:stale`, severity: 'advisory', schoolId: id,
          title: `${id} has evidence older than 180 days`,
          what: `${stale.title} was checked on ${formatDisplayDate(stale.checked)}.`,
          why: 'Admission dates, fees and NS policies can change between cycles.',
          action: 'Re-open the official source and verify the dates before acting.',
          when: 'Now', url: isSafeHttpUrl(stale.url) ? stale.url : undefined,
        })
      }
    }
  }

  if (openIds.length >= 2) {
    warnings.push({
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
    if (!Object.hasOwn(SEVERITY_RANK, warning.severity)) continue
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
    return { label: 'NS completed', detail: ordValid ? `ORD ${formatDisplayDate(ord)}` : 'ORD date not provided', phase: 'completed' }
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
    return { label: `${days} day${days === 1 ? '' : 's'} until ORD`, detail: `ORD ${formatDisplayDate(ord)}`, phase: 'until' }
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
  for (const school of Array.isArray(schools) ? schools : []) {
    if (!school) continue
    const id = schoolId(school)
    const windowUrl = firstSafeSourceUrl(school)
    const { open, close } = applicationWindow(school)
    if (open && close) {
      events.push({
        id: `${id.toLowerCase()}-application-window-${open}`,
        title: `${id} application window (closes ${formatDisplayDate(close)})`,
        start: open, end: close, url: windowUrl,
      })
    } else if (close) {
      events.push({ id: `${id.toLowerCase()}-deadline-${close}`, title: `${id} application deadline`, start: close, url: windowUrl })
    }
    if (isValidIsoDate(school.report)) {
      events.push({
        id: `${id.toLowerCase()}-reporting-${school.report}`,
        title: `${id} reporting date (published)`,
        start: school.report,
        end: school.report,
        url: getSourceUrl(school, school.reportSource) ?? windowUrl,
      })
    }
  }

  if (isValidIsoDate(input.ord)) {
    events.push({ id: 'ord-national-service', title: 'ORD (National Service)', start: input.ord, end: input.ord })
  }
  return normalizeEvents(events)
}

/** Multi-year timeline with application bars clipped per calendar year. */
export function buildTimeline(schools: Uni[], input: OverviewInput): TimelineYear[] {
  const safeSchools = (Array.isArray(schools) ? schools : []).filter(Boolean)
  const dates = [input.today, input.ord, ...safeSchools.flatMap(s => {
    const { open, close } = applicationWindow(s)
    return [open, close, s.report]
  })].filter(isValidIsoDate)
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
      const { open, close } = applicationWindow(school)
      const { report } = school
      if (open && close && close >= yearStart && open <= yearEnd) {
        const start = open < yearStart ? yearStart : open
        const end = close > yearEnd ? yearEnd : close
        const left = pct(start)
        // Include the closing day in the bar width.
        const right = (((diffDays(yearStart, end) ?? 0) + 1) / days) * 100
        bars.push({
          key: `${id}:window:${year}`, schoolId: id, start, end, left, width: right - left,
          state: windowState(school, input.today), clippedStart: open < yearStart, clippedEnd: close > yearEnd,
          url: firstSafeSourceUrl(school),
        })
      }
      addMarker('deadline', close, `${id} application deadline`, id)
      addMarker('report', report, `${id} reporting date (published)`, id)
    }
    addMarker('ord', input.ord, 'ORD (National Service)')

    function addMarker(kind: TimelineMarker['kind'], date: string | null | undefined, label: string, schoolId?: string) {
      if (!isValidIsoDate(date) || date < yearStart || date > yearEnd) return
      const key = schoolId ? `${schoolId}:${kind}:${date}` : `${kind}:${date}`
      milestones.push({ key, kind, ...(schoolId && { schoolId }), label, date, left: pct(date), daysFromToday: diffDays(input.today, date) })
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
    const whatIf = recommendForSchool(school, { ...input, status: isValidIsoDate(input.today) && whatIfOrd <= input.today ? 'Completed' : 'Serving', ord: whatIfOrd })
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
      changed: base.state !== whatIf.state || base.matriculation !== whatIf.matriculation,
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

export function buildOverview(schools: Uni[], input: OverviewInput) {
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

  // Stable sorting preserves shortlist order when priorities and deadlines tie.
  const deadline = (r: Recommendation) => r.daysToClose !== null && r.daysToClose >= 0 ? r.daysToClose : Infinity
  const top = [...recommendations].sort((a, b) => STATE_PRIORITY[a.state] - STATE_PRIORITY[b.state] || deadline(a) - deadline(b))[0] ?? null
  let nextDeadline: NextDeadline | null = null
  for (const rec of recommendations) {
    if (rec.close && deadline(rec) < (nextDeadline?.days ?? Infinity)) {
      nextDeadline = { schoolId: rec.schoolId, schoolName: rec.schoolName, date: rec.close, days: rec.daysToClose }
    }
  }

  return {
    today: input.today, todayValid, ord: input.ord, ordValid, status: input.status, nsStatus, daysToOrd,
    ordCountdown: ordCountdown(input.status, input.ord, input.today),
    recommendations, warnings, events, timeline, top, nextDeadline, counts,
  }
}

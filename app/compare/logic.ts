import type { Uni } from '../../lib/types'

export type TopicId =
  | 'window'
  | 'early'
  | 'documents'
  | 'choices'
  | 'selection'
  | 'ns'
  | 'matriculation'
  | 'scholarships'
  | 'aid'
  | 'other'

export type TopicDef = { id: TopicId; title: string }

export const TOPICS: TopicDef[] = [
  { id: 'window', title: 'Application window' },
  { id: 'early', title: 'Early admission' },
  { id: 'documents', title: 'Documents & final-semester applicants' },
  { id: 'choices', title: 'Programme choices' },
  { id: 'selection', title: 'Interviews, outcomes & appeals' },
  { id: 'ns', title: 'National Service & returning NSmen' },
  { id: 'matriculation', title: 'Matriculation & term start' },
  { id: 'scholarships', title: 'Scholarships' },
  { id: 'aid', title: 'Financial aid' },
  { id: 'other', title: 'Other published details' },
]

const FEE_RULE = /\bfees?\b/i

const TOPIC_RULES: [TopicId, RegExp][] = [
  ['window', /application window/i],
  ['early', /early admission/i],
  ['documents', /supporting document|document deadline|^documents$|late document|final-semester/i],
  ['choices', /programme choice/i],
  ['selection', /interview|outcome|acceptance|appeal|selection/i],
  ['ns', /national servic|returning nsmen|\bns\b|reserved place/i],
  ['matriculation', /matriculation/i],
  ['scholarships', /scholarship/i],
  ['aid', /financial aid/i],
]

export function isFeeLabel(label: string): boolean {
  return FEE_RULE.test(label)
}

export function topicForLabel(label: string): TopicId {
  if (isFeeLabel(label)) return 'other'
  for (const [id, rule] of TOPIC_RULES) {
    if (rule.test(label)) return id
  }
  return 'other'
}

export function feeFacts(uni: Uni): Uni['facts'] {
  return uni.facts.filter((fact) => isFeeLabel(fact.label))
}

export type TopicGroup = {
  id: TopicId
  title: string
  left: Uni['facts']
  right: Uni['facts']
}

export function groupTopics(left: Uni, right: Uni): TopicGroup[] {
  const leftFacts = left.facts.filter((fact) => !isFeeLabel(fact.label))
  const rightFacts = right.facts.filter((fact) => !isFeeLabel(fact.label))

  return TOPICS.map((topic) => ({
    id: topic.id,
    title: topic.title,
    left: leftFacts.filter((fact) => topicForLabel(fact.label) === topic.id),
    right: rightFacts.filter((fact) => topicForLabel(fact.label) === topic.id),
  })).filter((group) => group.id !== 'other' || group.left.length > 0 || group.right.length > 0)
}

const DAY = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function parseIso(iso?: string): number | null {
  if (!iso) return null
  const time = Date.parse(`${iso}T00:00:00Z`)
  return Number.isNaN(time) ? null : time
}

export function formatDay(iso?: string): string {
  const time = parseIso(iso)
  if (time === null) return 'Not published'
  const date = new Date(time)
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

function formatMonth(time: number): string {
  const date = new Date(time)
  return `${MONTHS[date.getUTCMonth()]} '${String(date.getUTCFullYear()).slice(-2)}`
}

export type AxisTick = { value: number; left: number; label: string }
export type WindowAxis = { start: number; end: number; ticks: AxisTick[] }

export function buildWindowAxis(universities: Uni[]): WindowAxis | null {
  const dates: number[] = []
  for (const uni of universities) {
    const open = parseIso(uni.open)
    const close = parseIso(uni.close)
    if (open !== null) dates.push(open)
    if (close !== null) dates.push(close)
  }
  if (dates.length === 0) return null

  const min = Math.min(...dates)
  const max = Math.max(...dates)
  const minDate = new Date(min)
  const maxDate = new Date(max)
  const start = Date.UTC(minDate.getUTCFullYear(), minDate.getUTCMonth(), 1)
  const end = Date.UTC(maxDate.getUTCFullYear(), maxDate.getUTCMonth() + 1, 1)
  const span = end - start

  const ticks: AxisTick[] = []
  for (
    let cursor = start, month = 0;
    cursor <= end && month < 120;
    cursor = Date.UTC(
      new Date(cursor).getUTCFullYear(),
      new Date(cursor).getUTCMonth() + 1,
      1,
    ), month += 1
  ) {
    ticks.push({
      value: cursor,
      left: ((cursor - start) / span) * 100,
      label: formatMonth(cursor),
    })
  }

  return { start, end, ticks }
}

export type WindowGeometry = { left: number; width: number; days: number | null }

export function windowGeometry(
  openIso: string | undefined,
  closeIso: string | undefined,
  axis: WindowAxis | null,
): WindowGeometry | null {
  const open = parseIso(openIso)
  const close = parseIso(closeIso)
  if (open === null && close === null) return null
  const startRaw = open ?? close!
  const endRaw = (close ?? open!) + DAY
  const start = Math.max(axis?.start ?? startRaw, Math.min(startRaw, endRaw))
  const end = Math.min(endRaw, axis?.end ?? endRaw)
  const domainStart = axis?.start ?? start
  const domainEnd = axis?.end ?? end
  const span = Math.max(domainEnd - domainStart, DAY)

  return {
    left: Math.max(0, Math.min(100, ((start - domainStart) / span) * 100)),
    width: Math.max(0, Math.min(100, ((end - start) / span) * 100)),
    days: open !== null && close !== null ? Math.round(Math.abs(close - open) / DAY) + 1 : null,
  }
}

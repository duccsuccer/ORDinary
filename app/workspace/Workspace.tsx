'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  LayoutDashboard,
  Pencil,
  RotateCcw,
  Share2,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react'
import { z } from 'zod'
import Returning from '../returning/Returning'
import {schoolsFor} from '../../lib/qualifications'
import { universities } from '../../lib/data'
import { readShare, share } from '../../lib/export'
import type { Uni } from '../../lib/types'
import Overview from '../overview/Overview'
import Progress, { progressSchema } from '../progress/Progress'
import styles from './Workspace.module.css'

const STORAGE_KEY = 'ordinary.plan.v1'
const BACKUP_MAX_BYTES = 1_000_000
const ALL_SCHOOL_IDS = universities.map((uni) => uni.id)

type ProgressData = z.infer<typeof progressSchema>

const nsStatusSchema = z.enum(['Serving', 'Awaiting', 'Completed'])
type NsStatus = z.infer<typeof nsStatusSchema>

const qualificationSchema = z.enum([
  'Polytechnic Diploma',
  'A-Level',
  'IB',
  'Other qualification',
])
type Qualification = z.infer<typeof qualificationSchema>

const gpaBandSchema = z.enum([
  'not_provided',
  '4.0+',
  '3.5-3.99',
  '3.0-3.49',
  'below-3.0',
])
type GpaBand = z.infer<typeof gpaBandSchema>

const QUALIFICATIONS: Qualification[] = [
  'Polytechnic Diploma',
  'A-Level',
  'IB',
  'Other qualification',
]

const STATUS_OPTIONS: { value: NsStatus; label: string }[] = [
  { value: 'Serving', label: 'Serving now' },
  { value: 'Awaiting', label: 'Awaiting enlistment' },
  { value: 'Completed', label: 'Completed NS' },
]

const STATUS_PREVIEW: Record<NsStatus, string> = {
  Serving: 'Currently serving NS',
  Awaiting: 'Awaiting enlistment',
  Completed: 'NS completed',
}

const GPA_OPTIONS: { value: GpaBand; label: string }[] = [
  { value: 'not_provided', label: 'Prefer not to say' },
  { value: '4.0+', label: '4.0 and above' },
  { value: '3.5-3.99', label: '3.5 – 3.99' },
  { value: '3.0-3.49', label: '3.0 – 3.49' },
  { value: 'below-3.0', label: 'Below 3.0' },
]

const isoDateString = z
  .string()
  .refine((value) => value === '' || isIsoDate(value), 'Enter a valid date.')

const answersSchema = z.object({
  qualification: qualificationSchema,
  gradYear: z.number().int().min(2000).max(2100),
  nsStatus: nsStatusSchema,
  enlistment: isoDateString,
  ord: isoDateString,
  ordUnknown: z.boolean(),
  schools: z.array(z.string().min(1).max(40)).max(64),
  fields: z.string().max(160),
  intakeYear: z.number().int().min(2000).max(2100),
  early: z.boolean(),
  aptitude: z.boolean(),
  scholarship: z.boolean(),
  gpaBand: gpaBandSchema,
})

type Answers = z.infer<typeof answersSchema>

const planEnvelopeSchema = z.object({
  version: z.literal(1),
  onboarded: z.boolean(),
  step: z.number().int().min(0).max(1),
  answers: answersSchema,
  progress: z.unknown(),
})

const backupFileSchema = planEnvelopeSchema.extend({
  app: z.literal('ordinary').optional(),
  exportedAt: z.string().optional(),
})

type PlanState = {
  version: 1
  onboarded: boolean
  step: number
  answers: Answers
  progress: ProgressData
}

type Tab = 'overview' | 'progress' | 'share'
type IncomingShare = { ids: string[]; invalid: boolean }
type ShareLink = { url: string; ids: string[] }

function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1] ?? 0)
  const month = Number(match[2] ?? 0)
  const day = Number(match[3] ?? 0)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function singaporeToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function displayDate(value: string): string {
  if (!isIsoDate(value)) return value
  return new Intl.DateTimeFormat('en-SG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

function daysUntil(target: string, today: string): number | null {
  if (!isIsoDate(target) || !isIsoDate(today)) return null
  const toUtc = (value: string) => {
    const [year, month, day] = value.split('-').map(Number)
    return Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)
  }
  return Math.round((toUtc(target) - toUtc(today)) / 86_400_000)
}

function academicYear(intakeYear: number): string {
  return `${intakeYear}/${String((intakeYear + 1) % 100).padStart(2, '0')}`
}

function yearOptions(start: number, end: number, include: number): number[] {
  const values = new Set<number>()
  for (let year = start; year <= end; year += 1) values.add(year)
  values.add(include)
  return Array.from(values).sort((a, b) => a - b)
}

function sanitizeAnswers(input: Answers, onboarded: boolean): Answers {
  const allowed = new Set(ALL_SCHOOL_IDS)
  const schools = Array.from(new Set(input.schools.filter((id) => allowed.has(id))))
  const orderedSchools =
    schools.length > 0
      ? ALL_SCHOOL_IDS.filter((id) => schools.includes(id))
      : [...ALL_SCHOOL_IDS]
  const ordUnknown = input.ordUnknown || (input.ord === '' && onboarded)
  return {
    ...input,
    schools: orderedSchools,
    ordUnknown,
    ord: ordUnknown ? '' : input.ord,
    fields: input.fields.slice(0, 160),
  }
}

function createDefaultPlan(today: string): PlanState {
  const year = Number(today.slice(0, 4))
  return {
    version: 1,
    onboarded: false,
    step: 0,
    answers: {
      qualification: 'Polytechnic Diploma',
      gradYear: year,
      nsStatus: 'Serving',
      enlistment: '',
      ord: '',
      ordUnknown: true,
      schools: [...ALL_SCHOOL_IDS],
      fields: '',
      intakeYear: 2027,
      early: false,
      aptitude: false,
      scholarship: false,
      gpaBand: 'not_provided',
    },
    progress: progressSchema.parse({}),
  }
}

function clearHash(): void {
  if (typeof window === 'undefined') return
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}`,
  )
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the legacy copy path.
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    return copied
  } catch {
    return false
  }
}

export default function Workspace() {
  const [today] = useState(singaporeToday)
  const [plan, setPlan] = useState<PlanState>(() => createDefaultPlan(today))
  const [hydrated, setHydrated] = useState(false)
  const [editing, setEditing] = useState(false)
  const [tab, setTab] = useState<Tab>('overview')
  const [incomingShare, setIncomingShare] = useState<IncomingShare | null>(null)
  const [notice, setNotice] = useState('')
  const [storageError, setStorageError] = useState('')
  const [shareLink, setShareLink] = useState<ShareLink | null>(null)
  const [shareMessage, setShareMessage] = useState('')
  const [restoreError, setRestoreError] = useState('')
  const [restoreMessage, setRestoreMessage] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const initializedRef = useRef(false)
  const skipNextSaveRef = useRef(false)

  useEffect(()=>{
    function previewShare(){
      if(!window.location.hash.startsWith('#share='))return
      const ids=readShare(window.location.hash,ALL_SCHOOL_IDS)
      setIncomingShare({ids:ids??[],invalid:!ids?.length})
    }
    window.addEventListener('hashchange',previewShare)
    return ()=>window.removeEventListener('hashchange',previewShare)
  },[])
  const previousPlan = useRef<PlanState|null>(null)
  useEffect(()=>{
    if(!hydrated)return
    window.scrollTo(0,0)
    const title=document.querySelector('main h1')
    if(title instanceof HTMLElement){
      title.tabIndex=-1
      title.focus({preventScroll:true})
    }
  },[hydrated,plan.step,editing,plan.onboarded])
  const todayYear = Number(today.slice(0, 4))

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    queueMicrotask(() => {

    const warnings: string[] = []
    let nextPlan = createDefaultPlan(today)
    let savedRaw: string | null = null

    try {
      savedRaw = window.localStorage.getItem(STORAGE_KEY)
    } catch {
      warnings.push(
        'This browser blocked local storage, so your plan will only last for this visit.',
      )
    }

    if (savedRaw) {
      try {
        const stored = planEnvelopeSchema.safeParse(JSON.parse(savedRaw) as unknown)
        if (!stored.success) {
          warnings.push("We couldn't read your saved plan, so we started fresh.")
        } else {
          const savedProgress = progressSchema.safeParse(stored.data.progress)
          if (!savedProgress.success) {
            warnings.push("Saved progress couldn't be read and was reset.")
          }
          const safeAnswers = sanitizeAnswers(stored.data.answers, stored.data.onboarded)
          if (
            safeAnswers.schools.length !== stored.data.answers.schools.length ||
            stored.data.answers.schools.length === 0
          ) {
            warnings.push(
              'Some saved university choices were unavailable and have been updated.',
            )
          }
          nextPlan = {
            version: 1,
            onboarded: stored.data.onboarded,
            step: stored.data.step === 1 ? 1 : 0,
            answers: safeAnswers,
            progress: savedProgress.success
              ? savedProgress.data
              : progressSchema.parse({}),
          }
        }
      } catch {
        warnings.push("We couldn't read your saved plan, so we started fresh.")
      }
    }

    const hash = window.location.hash
    if (hash) {
      const params = new URLSearchParams(hash.replace(/^#/, ''))
      const ordParam = params.get('ord')
      const shareParam = params.get('share')

      if (ordParam !== null && shareParam === null) {
        if (isIsoDate(ordParam) && ordParam>='2000-01-01' && ordParam<='2100-12-31') {
          if(nextPlan.onboarded && nextPlan.answers.ord!==ordParam){
            previousPlan.current=nextPlan
            setEditing(true)
            nextPlan={...nextPlan,step:0}
          }
          nextPlan = {
            ...nextPlan,
            answers: {
              ...nextPlan.answers,
              ord: ordParam,
              ordUnknown: false,
              nsStatus:
                ordParam <= today
                  ? 'Completed'
                  : nextPlan.answers.nsStatus === 'Awaiting'
                    ? 'Awaiting'
                    : 'Serving',
            },
          }
        } else {
          warnings.push("The ORD date in that link wasn't valid, so it wasn't applied.")
        }
        clearHash()
      }

      if (shareParam !== null) {
        const shared = readShare(`#share=${shareParam}`, ALL_SCHOOL_IDS)
        if (shared && shared.length > 0) {
          setIncomingShare({ ids: shared, invalid: false })
        } else {
          setIncomingShare({ ids: [], invalid: true })
        }
      }
    }

    if (savedRaw && warnings.some(w=>w.includes("couldn't"))) {
      try { window.localStorage.setItem(STORAGE_KEY+'.recovery',savedRaw) }
      catch { skipNextSaveRef.current=true }
    }
    setPlan(nextPlan)
    if (warnings.length > 0) setNotice(warnings.join(' '))
    setHydrated(true)
    })
  }, [today])

  useEffect(() => {
    if (!hydrated || editing) return
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false
      return
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plan))
      queueMicrotask(()=>setStorageError(''))
    } catch {
      queueMicrotask(()=>setStorageError('Local saving failed. Download a backup before leaving this page.'))
    }
  }, [hydrated, plan, editing])

  const answers = plan.answers
  const selectedSchools = useMemo<Uni[]>(
    () => schoolsFor(answers.qualification).filter((uni) => answers.schools.includes(uni.id)),
    [answers.schools,answers.qualification],
  )
  const selectedKey = selectedSchools.map((uni) => uni.id).join('|')

  const effectiveOrd =
    !answers.ordUnknown && isIsoDate(answers.ord) ? answers.ord : ''
  const effectiveStatus: NsStatus =
    answers.nsStatus === 'Completed' || (effectiveOrd !== '' && effectiveOrd <= today)
      ? 'Completed'
      : answers.nsStatus
  const daysToOrd = daysUntil(effectiveOrd, today)
  const ordUnknownLabel =
    answers.nsStatus === 'Completed'
      ? "I don't remember my exact ORD date"
      : "I don't know my ORD date yet"

  let enlistmentError = ''
  if (answers.nsStatus !== 'Completed' && answers.enlistment) {
    if (!isIsoDate(answers.enlistment)) {
      enlistmentError = 'Enter a valid enlistment date (YYYY-MM-DD).'
    } else if (answers.nsStatus === 'Serving' && answers.enlistment > today) {
      enlistmentError =
        'That enlistment date is in the future. Choose Awaiting enlistment if you have not enlisted yet.'
    } else if (answers.nsStatus === 'Awaiting' && answers.enlistment < today) {
      enlistmentError =
        'That enlistment date has passed. Choose Serving if you have already enlisted.'
    }
  }

  let ordError = ''
  if (!answers.ordUnknown) {
    if (!answers.ord) {
      ordError = `Enter your ORD date, or select “${ordUnknownLabel}”.`
    } else if (!isIsoDate(answers.ord)) {
      ordError = 'Enter a valid ORD date (YYYY-MM-DD).'
    } else if (answers.nsStatus === 'Completed' && answers.ord > today) {
      ordError =
        'That ORD date is in the future. Choose Serving or Awaiting enlistment, or update the date.'
    } else if (answers.nsStatus !== 'Completed' && answers.ord <= today) {
      ordError = 'This ORD date has arrived or passed. Set your NS status to Completed.'
    } else if (
      answers.enlistment &&
      isIsoDate(answers.enlistment) &&
      answers.ord <= answers.enlistment
    ) {
      ordError = 'ORD must be after your enlistment date.'
    }
  }

  const schoolError =
    answers.schools.length === 0
      ? 'Choose at least one university so we can build your plan.'
      : ''
  const stepInvalid =
    plan.step === 0 ? Boolean(ordError || enlistmentError) : Boolean(schoolError)
  const gradYearOptions = yearOptions(todayYear - 6, todayYear + 6, answers.gradYear)
  const intakeYearOptions = yearOptions(todayYear, todayYear + 6, answers.intakeYear)
  const activeShareUrl =
    shareLink && shareLink.ids.join('|') === selectedKey ? shareLink.url : ''
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  function updateAnswers(patch: Partial<Answers>): void {
    setPlan((prev) => ({
      ...prev,
      answers: { ...prev.answers, ...patch },
    }))
  }

  function handleOrdChange(value: string): void {
    setPlan((prev) => {
      const nextAnswers: Answers = {
        ...prev.answers,
        ord: value,
        ordUnknown: false,
      }
      if (isIsoDate(value) && value <= today) nextAnswers.nsStatus = 'Completed'
      return { ...prev, answers: nextAnswers }
    })
  }

  function handleUnknownChange(checked: boolean): void {
    setPlan((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        ordUnknown: checked,
        ord: checked ? '' : prev.answers.ord,
      },
    }))
  }

  function toggleSchool(id: string): void {
    const next = answers.schools.includes(id)
      ? answers.schools.filter((school) => school !== id)
      : [...answers.schools, id]
    updateAnswers({
      schools: ALL_SCHOOL_IDS.filter((school) => next.includes(school)),
    })
  }

  function handlePrimary(): void {
    if (stepInvalid) return
    if (plan.step === 0) {
      setPlan((prev) => ({ ...prev, step: 1 }))
      return
    }
    setPlan((prev) => ({
      ...prev,
      onboarded: true,
      step: 0,
      answers: {
        ...prev.answers,
        fields: prev.answers.fields.trim(),
        ord: prev.answers.ordUnknown ? '' : prev.answers.ord,
      },
    }))
    setEditing(false)
    setTab('overview')
  }

  function startEditing(): void {
    previousPlan.current=plan
    setEditing(true)
    setPlan((prev) => ({ ...prev, step: 0 }))
    setTab('overview')
    setShareMessage('')
  }

  function cancelEditing(): void {
    setEditing(false)
    if(previousPlan.current)setPlan(previousPlan.current)
  }

  function cloneShared(): void {
    if (!incomingShare || incomingShare.invalid) return
    const ids = plan.onboarded ? [...new Set([...plan.answers.schools,...incomingShare.ids])] : incomingShare.ids
    setPlan((prev) => ({
      ...prev,
      answers: { ...prev.answers, schools: [...ids] },
    }))
    setIncomingShare(null)
    setShareLink(null)
    setShareMessage('')
    clearHash()
    setNotice(
      `${incomingShare.ids.length} shared ${incomingShare.ids.length === 1 ? 'university was' : 'universities were'} added to your shortlist.`,
    )
  }

  function dismissShared(): void {
    setIncomingShare(null)
    clearHash()
  }

  async function handleCreateShareLink(): Promise<void> {
    if (selectedSchools.length === 0) {
      setShareMessage('Choose at least one university before creating a link.')
      return
    }
    const ids = selectedSchools.map((uni) => uni.id)
    try {
      const url = window.location.origin + share(ids)
      setShareLink({ url, ids })
      setShareMessage('Share link ready. Only these university choices are included.')
    } catch {
      setShareMessage('Could not create a share link in this browser.')
    }
  }

  async function handleCopyLink(): Promise<void> {
    if (!activeShareUrl) return
    const copied = await copyText(activeShareUrl)
    setShareMessage(
      copied
        ? 'Link copied to clipboard.'
        : 'Could not copy automatically. Select the link above and copy it.',
    )
  }

  async function handleNativeShare(): Promise<void> {
    if (!activeShareUrl || typeof navigator.share !== 'function') return
    try {
      await navigator.share({
        title: 'ORDinary shortlist',
        text: 'My university shortlist on ORDinary',
        url: activeShareUrl,
      })
      setShareMessage('Shared.')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShareMessage('Sharing was unavailable. Copy the link instead.')
    }
  }

  function handleDownloadBackup(): void {
    try {
      const payload = {
        app: 'ordinary',
        version: 1,
        exportedAt: new Date().toISOString(),
        onboarded: plan.onboarded,
        step: plan.step,
        answers: plan.answers,
        progress: plan.progress,
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `ordinary-plan-${today}.json`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setRestoreError('')
      setRestoreMessage(
        'Backup downloaded. It includes personal plan data, so keep it private.',
      )
    } catch {
      setRestoreMessage('')
      setRestoreError('Could not create the backup file in this browser.')
    }
  }

  async function handleRestore(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0]
    event.target.value = ''
    setRestoreError('')
    setRestoreMessage('')
    if (!file) return
    if (file.size > BACKUP_MAX_BYTES) {
      setRestoreError('That backup is larger than 1 MB and was not restored.')
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      setRestoreError('Could not read that file. Try again.')
      return
    }
    let raw: unknown
    try {
      raw = JSON.parse(text) as unknown
    } catch {
      setRestoreError('That file is not valid JSON, so nothing changed.')
      return
    }
    const parsed = backupFileSchema.safeParse(raw)
    if (!parsed.success) {
      setRestoreError(
        'That file is not a valid ORDinary backup or uses an unsupported version.',
      )
      return
    }
    const restoredProgress = progressSchema.safeParse(parsed.data.progress)
    if (!restoredProgress.success) {
      setRestoreError('That backup has invalid progress data, so nothing changed.')
      return
    }
    const allowed = new Set(ALL_SCHOOL_IDS)
    const schools = Array.from(
      new Set(parsed.data.answers.schools.filter((id) => allowed.has(id))),
    )
    if (schools.length === 0) {
      setRestoreError(
        'That backup has no available universities, so nothing changed.',
      )
      return
    }
    const restored: PlanState = {
      version: 1,
      onboarded: parsed.data.onboarded,
      step: parsed.data.step === 1 ? 1 : 0,
      answers: sanitizeAnswers({ ...parsed.data.answers, schools }, parsed.data.onboarded),
      progress: restoredProgress.data,
    }
    if(!window.confirm('Replace this device’s current plan and progress with the backup?'))return
    setPlan(restored)
    setEditing(false)
    setTab('overview')
    setIncomingShare(null)
    setShareLink(null)
    setShareMessage('')
    setConfirmReset(false)
    clearHash()
    setRestoreMessage('Backup restored on this device.')
  }

  function handleReset(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY+'.recovery')
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      setStorageError('Storage access blocked. Clear site data in your browser to remove any saved copy.')
    }
    skipNextSaveRef.current = true
    setPlan(createDefaultPlan(today))
    setEditing(false)
    setTab('overview')
    setIncomingShare(null)
    setShareLink(null)
    setShareMessage('')
    setRestoreError('')
    setRestoreMessage('')
    setConfirmReset(false)
    clearHash()
    previousPlan.current=null
    setNotice('Plan reset. Check any storage warning above.')
  }

  const showOnboarding = !plan.onboarded || editing
  const countdownText =
    daysToOrd === null
      ? ''
      : daysToOrd === 0
        ? 'ORD today'
        : daysToOrd < 0
          ? `${Math.abs(daysToOrd)} ${Math.abs(daysToOrd) === 1 ? 'day' : 'days'} ago`
          : `${daysToOrd} ${daysToOrd === 1 ? 'day' : 'days'} to ORD`
  const ordRouteNote = !effectiveOrd
    ? 'ORD date not provided — no countdown is assumed.'
    : daysToOrd === 0
      ? `ORD today, ${displayDate(effectiveOrd)}.`
      : daysToOrd !== null && daysToOrd < 0
        ? `ORD was ${displayDate(effectiveOrd)}.`
        : `ORD ${displayDate(effectiveOrd)}.`
  const activeInterestLabels = [
    answers.early ? 'Early admissions' : '',
    answers.aptitude ? 'Aptitude-based' : '',
    answers.scholarship ? 'Scholarships & aid' : '',
  ].filter(Boolean)

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        {incomingShare && (
          <section className={styles.sharedBanner} aria-label="Shared shortlist preview">
            <div className={styles.sharedBody}>
              <span className={styles.sharedIcon} aria-hidden="true">
                {incomingShare.invalid ? (
                  <AlertTriangle size={19} />
                ) : (
                  <Share2 size={19} />
                )}
              </span>
              <div className={styles.sharedCopyWrap}>
                <p className={styles.kicker}>Shared with you</p>
                <h2 className={styles.sharedTitle}>
                  {incomingShare.invalid
                    ? "This share link can't be opened"
                    : `${incomingShare.ids.length} ${
                        incomingShare.ids.length === 1 ? 'university' : 'universities'
                      } shared`}
                </h2>
                {incomingShare.invalid ? (
                  <p className={styles.sharedCopy}>
                    It may be incomplete, tampered with, or contain no universities
                    available in this version.
                  </p>
                ) : (
                  <>
                    <p className={styles.sharedCopy}>
                      Only this shortlist travelled in the link. ORD dates, grades,
                      notes and progress were never included. Cloning replaces your
                      selected schools on this device.
                    </p>
                    <div className={styles.chips}>
                      {universities
                        .filter((uni) => incomingShare.ids.includes(uni.id))
                        .map((uni) => (
                          <span key={uni.id} className={styles.chip}>
                            <strong>{uni.id}</strong>
                            <span className={styles.chipName}>{uni.name}</span>
                          </span>
                        ))}
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className={styles.sharedActions}>
              {!incomingShare.invalid && (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnLime}`}
                  onClick={cloneShared}
                >
                  <Check size={17} aria-hidden="true" />
                  Clone these schools
                </button>
              )}
              <button type="button" className={styles.btn} onClick={dismissShared}>
                {incomingShare.invalid ? 'Dismiss' : 'Not now'}
              </button>
            </div>
          </section>
        )}

        {notice && (
          <div className={`${styles.notice} ${styles.noticeInfo}`} role="status">
            <span className={styles.noticeCopy}>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{notice}</span>
            </span>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setNotice('')}
              aria-label="Dismiss message"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {storageError && (
          <div className={`${styles.notice} ${styles.noticeWarn}`} role="alert">
            <span className={styles.noticeCopy}>
              <AlertTriangle size={18} aria-hidden="true" />
              <span>{storageError}</span>
            </span>
          </div>
        )}

        {showOnboarding ? (
          <>
            <header className={styles.onboardHead}>
              <p className={styles.kicker}>Guided plan · Step {plan.step + 1} of 2</p>
              <h1 className={styles.title}>
                {plan.step === 0
                  ? 'Start with your NS timeline.'
                  : 'Shape your university shortlist.'}
              </h1>
              <p className={styles.lede}>
                {plan.step === 0
                  ? 'Two short steps. New plans are saved automatically on this device — no account needed.'
                  : 'Choose the universities you are considering and what you want us to keep in view. You can edit this later.'}
              </p>
            </header>

            <div className={styles.onboardGrid}>
              <form
                className={styles.formCard}
                onSubmit={(event) => {
                  event.preventDefault()
                  handlePrimary()
                }}
                noValidate
              >
                <div className={styles.stepper}>
                  <span
                    className={`${styles.stepItem} ${
                      plan.step === 0 ? styles.stepActive : styles.stepDone
                    }`}
                  >
                    <span className={styles.stepNumber} aria-hidden="true">
                      {plan.step === 0 ? '1' : <Check size={14} />}
                    </span>
                    <span>About you</span>
                  </span>
                  <span className={styles.stepLine} aria-hidden="true" />
                  <span
                    className={`${styles.stepItem} ${
                      plan.step === 1 ? styles.stepActive : ''
                    }`}
                  >
                    <span className={styles.stepNumber} aria-hidden="true">
                      2
                    </span>
                    <span>Shortlist &amp; interests</span>
                  </span>
                </div>

                {plan.step === 0 ? (
                  <>
                    <div className={styles.fieldGrid}>
                      <div className={styles.field}>
                        <label className={styles.label} htmlFor="qualification">
                          Qualification
                        </label>
                        <select
                          id="qualification"
                          className={styles.control}
                          value={answers.qualification}
                          onChange={(event) =>
                            updateAnswers({
                              qualification: event.target.value as Qualification,
                            })
                          }
                        >
                          {QUALIFICATIONS.map((qualification) => (
                            <option key={qualification} value={qualification}>
                              {qualification==='A-Level'?'Singapore A-Level':qualification}
                            </option>
                          ))}
                        </select>
                        {answers.qualification !== 'Polytechnic Diploma' && (
                          <p className={styles.help}>
                           {answers.qualification==='A-Level'?'Singapore-Cambridge GCE A-Level. Some openings depend on results release.':answers.qualification==='IB'?'Check the exam session on each university’s IB page before applying.':'We can track your shortlist and NS milestones. Application dates for this qualification are unavailable.'}
                          </p>
                        )}
                      </div>

                      <div className={styles.field}>
                        <label className={styles.label} htmlFor="gradYear">
                          Graduation year
                        </label>
                        <select
                          id="gradYear"
                          className={styles.control}
                          value={answers.gradYear}
                          onChange={(event) =>
                            updateAnswers({ gradYear: Number(event.target.value) })
                          }
                        >
                          {gradYearOptions.map((year) => (
                            <option key={year} value={year}>
                              {year}
                            </option>
                          ))}
                        </select>
                      </div>

                      <fieldset
                        className={`${styles.field} ${styles.fieldFull} ${styles.fieldset}`}
                      >
                        <legend className={styles.label}>NS status</legend>
                        <div className={styles.segmented}>
                          {STATUS_OPTIONS.map((option) => (
                            <label
                              key={option.value}
                              className={`${styles.segment} ${
                                answers.nsStatus === option.value
                                  ? styles.segmentActive
                                  : ''
                              }`}
                            >
                              <input
                                className={styles.radio}
                                type="radio"
                                name="nsStatus"
                                value={option.value}
                                checked={answers.nsStatus === option.value}
                                onChange={() =>
                                  updateAnswers({ nsStatus: option.value })
                                }
                              />
                              <span>{option.label}</span>
                            </label>
                          ))}
                        </div>
                        <p className={styles.help}>
                          Choose where you are now. You can change this whenever your
                          NS timeline changes.
                        </p>
                      </fieldset>

                      {answers.nsStatus !== 'Completed' && (
                        <div className={styles.field}>
                          <label className={styles.label} htmlFor="enlistment">
                            Enlistment date{' '}
                            <span className={styles.optional}>Optional</span>
                          </label>
                          <input
                            id="enlistment"
                            className={styles.control}
                            type="date"
                            value={answers.enlistment}
                            onChange={(event) =>
                              updateAnswers({ enlistment: event.target.value })
                            }
                            aria-invalid={enlistmentError ? true : undefined}
                            aria-describedby={
                              enlistmentError ? 'enlistment-error' : undefined
                            }
                          />
                          {enlistmentError && (
                            <p
                              id="enlistment-error"
                              className={styles.errorText}
                              role="alert"
                            >
                              <AlertTriangle size={14} aria-hidden="true" />
                              <span>{enlistmentError}</span>
                            </p>
                          )}
                        </div>
                      )}

                      <div
                        className={`${styles.field} ${
                          answers.nsStatus === 'Completed' ? styles.fieldFull : ''
                        }`}
                      >
                        <label className={styles.label} htmlFor="ord">
                          ORD date
                        </label>
                        <input
                          id="ord"
                          className={styles.control}
                          type="date"
                          value={answers.ord}
                          disabled={answers.ordUnknown}
                          onChange={(event) => handleOrdChange(event.target.value)}
                          aria-invalid={ordError ? true : undefined}
                          aria-describedby={ordError ? 'ord-error' : 'ord-help'}
                        />
                        <label className={styles.inlineCheck}>
                          <input
                            type="checkbox"
                            checked={answers.ordUnknown}
                            onChange={(event) =>
                              handleUnknownChange(event.target.checked)
                            }
                          />
                          <span>{ordUnknownLabel}</span>
                        </label>
                        {ordError ? (
                          <p id="ord-error" className={styles.errorText} role="alert">
                            <AlertTriangle size={14} aria-hidden="true" />
                            <span>{ordError}</span>
                          </p>
                        ) : (
                          <p id="ord-help" className={styles.help}>
                            Dates follow Singapore time. Leave unknown if you have not
                            received your ORD date.
                          </p>
                        )}
                      </div>
                    </div>

                    <p className={styles.formNote}>
                      <ShieldCheck size={16} aria-hidden="true" />
                      <span>
                        Your answers stay in this browser. They are never sent to a
                        server and are not included in share links.
                      </span>
                    </p>
                  </>
                ) : (
                  <>
                    <fieldset className={styles.fieldset}>
                      <legend className={styles.label}>Interested universities</legend>
                      <div className={styles.fieldsetBar}>
                        <span className={styles.help}>Choose at least one.</span>
                        <div className={styles.miniActions}>
                          <button
                            type="button"
                            className={styles.linkBtn}
                            onClick={() =>
                              updateAnswers({ schools: [...ALL_SCHOOL_IDS] })
                            }
                            disabled={answers.schools.length === ALL_SCHOOL_IDS.length}
                          >
                            Select all
                          </button>
                          <span className={styles.miniDivider} aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            className={styles.linkBtn}
                            onClick={() => updateAnswers({ schools: [] })}
                            disabled={answers.schools.length === 0}
                          >
                            Clear
                          </button>
                          <span className={styles.countBadge}>
                            {answers.schools.length} selected
                          </span>
                        </div>
                      </div>
                      <div className={styles.schoolGrid}>
                        {universities.map((uni) => {
                          const checked = answers.schools.includes(uni.id)
                          return (
                            <label
                              key={uni.id}
                              className={`${styles.schoolRow} ${
                                checked ? styles.schoolRowActive : ''
                              }`}
                            >
                              <input
                                className={styles.checkInput}
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSchool(uni.id)}
                              />
                              <span className={styles.schoolCopy}>
                                <span className={styles.schoolId}>{uni.id}</span>
                                <span className={styles.schoolName}>{uni.name}</span>
                              </span>
                            </label>
                          )
                        })}
                      </div>
                      {schoolError && (
                        <p id="schools-error" className={styles.errorText} role="alert">
                          <AlertTriangle size={14} aria-hidden="true" />
                          <span>{schoolError}</span>
                        </p>
                      )}
                    </fieldset>

                    <div className={styles.fieldGrid}>
                      <div className={styles.field}>
                        <label className={styles.label} htmlFor="fields">
                          Interested study fields{' '}
                          <span className={styles.optional}>Optional</span>
                        </label>
                        <input
                          id="fields"
                          className={styles.control}
                          type="text"
                          maxLength={160}
                          placeholder="e.g. Engineering, Business, Computing"
                          value={answers.fields}
                          onChange={(event) =>
                            updateAnswers({ fields: event.target.value })
                          }
                        />
                        <p className={styles.help}>
                          A quick note for yourself. Kept on this device and never
                          shared.
                        </p>
                      </div>

                      <div className={styles.field}>
                        <label className={styles.label} htmlFor="intakeYear">
                          Preferred intake year
                        </label>
                        <select
                          id="intakeYear"
                          className={styles.control}
                          value={answers.intakeYear}
                          onChange={(event) =>
                            updateAnswers({ intakeYear: Number(event.target.value) })
                          }
                        >
                          {intakeYearOptions.map((year) => (
                            <option key={year} value={year}>
                              {year} · AY{academicYear(year)}
                            </option>
                          ))}
                        </select>
                        <p className={styles.help}>
                          For AY2027/28, choose 2027. Final matriculation depends on
                          official dates and NS requirements.
                        </p>
                      </div>

                      <fieldset className={`${styles.fieldset} ${styles.fieldFull}`}>
                        <legend className={styles.label}>
                          Also keep in view{' '}
                          <span className={styles.optional}>Optional</span>
                        </legend>
                        <div className={styles.toggleGrid}>
                          <label
                            className={`${styles.checkRow} ${
                              answers.early ? styles.checkRowActive : ''
                            }`}
                          >
                            <input
                              className={styles.checkInput}
                              type="checkbox"
                              checked={answers.early}
                              onChange={(event) =>
                                updateAnswers({ early: event.target.checked })
                              }
                            />
                            <span className={styles.checkCopy}>
                              <span className={styles.checkTitle}>Early admissions</span>
                              <span className={styles.checkHelp}>
                                Early rounds or opening windows where a university
                                offers them.
                              </span>
                            </span>
                          </label>
                          <label
                            className={`${styles.checkRow} ${
                              answers.aptitude ? styles.checkRowActive : ''
                            }`}
                          >
                            <input
                              className={styles.checkInput}
                              type="checkbox"
                              checked={answers.aptitude}
                              onChange={(event) =>
                                updateAnswers({ aptitude: event.target.checked })
                              }
                            />
                            <span className={styles.checkCopy}>
                              <span className={styles.checkTitle}>
                                Aptitude-based admissions (ABA)
                              </span>
                              <span className={styles.checkHelp}>
                                Portfolios, interviews or tests where a university
                                offers them.
                              </span>
                            </span>
                          </label>
                          <label
                            className={`${styles.checkRow} ${
                              answers.scholarship ? styles.checkRowActive : ''
                            }`}
                          >
                            <input
                              className={styles.checkInput}
                              type="checkbox"
                              checked={answers.scholarship}
                              onChange={(event) =>
                                updateAnswers({ scholarship: event.target.checked })
                              }
                            />
                            <span className={styles.checkCopy}>
                              <span className={styles.checkTitle}>
                                Scholarships &amp; financial aid
                              </span>
                              <span className={styles.checkHelp}>
                                Scholarship and aid deadlines relevant to you.
                              </span>
                            </span>
                          </label>
                        </div>
                      </fieldset>

                      {answers.qualification==='Polytechnic Diploma' && (<div className={`${styles.field} ${styles.fieldFull}`}>
                        <label className={styles.label} htmlFor="gpaBand">
                          GPA band <span className={styles.optional}>Optional</span>
                        </label>
                        <select
                          id="gpaBand"
                          className={styles.control}
                          value={answers.gpaBand}
                          onChange={(event) =>
                            updateAnswers({ gpaBand: event.target.value as GpaBand })
                          }
                        >
                          {GPA_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <p className={styles.help}>
                          Only a band, never an exact score. It stays on this device
                          and is never included in share links.
                        </p>
                      </div>)}
                    </div>
                  </>
                )}

                <div className={styles.formActions}>
                  <div className={styles.actionLeft}>
                    {plan.step === 1 && (
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() =>
                          setPlan((prev) => ({ ...prev, step: 0 }))
                        }
                      >
                        <ArrowLeft size={17} aria-hidden="true" />
                        Back
                      </button>
                    )}
                    {plan.onboarded && (
                      <button
                        type="button"
                        className={styles.linkBtn}
                        onClick={cancelEditing}
                      >
                        Back to my plan
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={stepInvalid}
                  >
                    {plan.step === 0 ? (
                      <>
                        Continue
                        <ArrowRight size={17} aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        {plan.onboarded ? 'Save and view plan' : 'See my plan'}
                        <Check size={17} aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              <aside className={styles.preview} aria-label="Live plan preview">
                <p className={styles.previewKicker}>Live preview</p>
                {daysToOrd === null ? (
                  <>
                    <p className={styles.previewCountdown}>ORD date unknown</p>
                    <p className={styles.previewLead}>
                      We&apos;ll keep timing flexible and won&apos;t guess dates for
                      you.
                    </p>
                  </>
                ) : (
                  <>
                    <p className={styles.previewCountdown}>{countdownText}</p>
                    <p className={styles.previewLead}>
                      {effectiveOrd ? displayDate(effectiveOrd) : ''}
                      {daysToOrd < 0 ? ' · ORD has passed' : ''}
                    </p>
                  </>
                )}

                <ol className={styles.previewRoute}>
                  <li className={`${styles.routeStop} ${styles.routeStopDone}`}>
                    <span className={styles.routeDot} aria-hidden="true" />
                    <p className={styles.routeLabel}>Applications</p>
                    <p className={styles.routeValue}>
                      Apply for AY2027/28
                    </p>
                    <p className={styles.routeNote}>
                      Application windows open at different times for each university.
                    </p>
                  </li>
                  <li
                    className={`${styles.routeStop} ${
                      effectiveStatus === 'Completed' ? styles.routeStopDone : ''
                    }`}
                  >
                    <span className={styles.routeDot} aria-hidden="true" />
                    <p className={styles.routeLabel}>National Service</p>
                    <p className={styles.routeValue}>
                      {STATUS_PREVIEW[effectiveStatus]}
                    </p>
                    <p className={styles.routeNote}>{ordRouteNote}</p>
                  </li>
                  <li className={styles.routeStop}>
                    <span className={styles.routeDot} aria-hidden="true" />
                    <p className={styles.routeLabel}>Matriculation</p>
                    <p className={styles.routeValue}>
                      Target intake {answers.intakeYear}
                    </p>
                    <p className={styles.routeNote}>
                      Final matriculation depends on each university&apos;s published
                      dates and NS requirements.
                    </p>
                  </li>
                </ol>

                <hr className={styles.previewDivider} />
                <p className={styles.routeLabel}>
                  Shortlist · {selectedSchools.length} of {universities.length}
                </p>
                {selectedSchools.length > 0 ? (
                  <div className={styles.previewChips}>
                    {selectedSchools.map((uni) => (
                      <span key={uni.id} className={styles.previewChip}>
                        {uni.id}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className={styles.routeNote}>No universities selected yet.</p>
                )}

                {(answers.fields.trim() || activeInterestLabels.length > 0) && (
                  <>
                    <hr className={styles.previewDivider} />
                    {answers.fields.trim() && (
                      <p className={styles.routeNote}>
                        Fields: {answers.fields.trim()}
                      </p>
                    )}
                    {activeInterestLabels.length > 0 && (
                      <p className={styles.routeNote}>
                        Tracking: {activeInterestLabels.join(' · ')}
                      </p>
                    )}
                  </>
                )}

                <p className={styles.previewFine}>
                  Preview only. Always check official university pages before acting
                  on a date.
                </p>
              </aside>
            </div>
          </>
        ) : (
          <>
            <header className={styles.shellTop}>
              <div className={styles.shellTitle}>
                <p className={styles.kicker}>AY2027/28 · {answers.qualification} · {displayDate(today)} SGT</p>
                <h1 className={styles.title}>Your university plan</h1>
                {answers.intakeYear!==2027 && <p role="status">Your target is {answers.intakeYear}. Only AY2027/28 application dates are available. Confirm whether an accepted offer can be held for your intake.</p>}
                {answers.qualification==='Other qualification' && <p role="alert">No application dates for this qualification. Confirm your route with admissions.</p>}
                <div className={styles.metaRow}>
                  <span className={styles.metaChip}>
                    <CalendarDays size={15} aria-hidden="true" />
                    <span>
                      ORD <strong>{effectiveOrd ? displayDate(effectiveOrd) : 'Unknown'}</strong>
                    </span>
                  </span>
                  <span className={styles.metaChip}>
                    <span>
                      NS <strong>{effectiveStatus}</strong>
                    </span>
                  </span>
                  <span className={styles.metaChip}>
                    <span>
                      Target <strong>{answers.intakeYear}</strong>
                    </span>
                  </span>
                  <span className={styles.metaChip}>
                    <span>
                      <strong>{selectedSchools.length}</strong>{' '}
                      {selectedSchools.length === 1 ? 'university' : 'universities'}
                    </span>
                  </span>
                </div>
              </div>
              <div className={styles.shellActions}>
                <button type="button" className={styles.btn} onClick={startEditing}>
                  <Pencil size={17} aria-hidden="true" />
                  Edit answers
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={() => setTab('share')}
                >
                  <Share2 size={17} aria-hidden="true" />
                  Share plan
                </button>
              </div>
            </header>

            <nav className={styles.tabs} aria-label="Workspace sections">
              <button
                type="button"
                className={`${styles.tab} ${
                  tab === 'overview' ? styles.tabActive : ''
                }`}
                aria-current={tab === 'overview' ? 'page' : undefined}
                onClick={() => setTab('overview')}
              >
                <LayoutDashboard size={17} aria-hidden="true" />
                Overview
              </button>
              <button
                type="button"
                className={`${styles.tab} ${
                  tab === 'progress' ? styles.tabActive : ''
                }`}
                aria-current={tab === 'progress' ? 'page' : undefined}
                onClick={() => setTab('progress')}
              >
                <ClipboardCheck size={17} aria-hidden="true" />
                Progress
              </button>
              <button
                type="button"
                className={`${styles.tab} ${tab === 'share' ? styles.tabActive : ''}`}
                aria-current={tab === 'share' ? 'page' : undefined}
                onClick={() => setTab('share')}
              >
                <Share2 size={17} aria-hidden="true" />
                Share &amp; data
              </button>
            </nav>

            <div className={styles.tabPanel}>
              {tab==='overview' && <Returning schools={selectedSchools} ord={effectiveOrd} today={today}
                accepted={selectedSchools.filter(u=>['Accepted','Reserved'].includes(plan.progress.unis[u.id]?.status)).map(u=>u.id)}
                done={Object.entries(plan.progress.checklist).filter(([k,v])=>k.startsWith('return:')&&v.done).map(([k])=>k.slice(7))}
                onChange={ids=>{
                  const now=new Date().toISOString()
                  setPlan(prev=>{
                    const checklist={...prev.progress.checklist}
                    for(const id of Object.keys(checklist))if(id.startsWith('return:')&&!ids.includes(id.slice(7)))delete checklist[id]
                    for(const id of ids)checklist['return:'+id]??={done:true,doneAt:now}
                    return {...prev,progress:{...prev.progress,checklist}}
                  })
                }}/>}
              {tab === 'overview' && (
                <Overview key={answers.qualification+selectedKey} fundingFirst={answers.scholarship} tracked={plan.progress.unis}
                  schools={selectedSchools}
                  ord={effectiveOrd}
                  status={effectiveStatus}
                  today={today}
                />
              )}

              {tab === 'progress' && (
                <Progress
                  key={answers.qualification+selectedKey}
                  schools={selectedSchools}
                  value={plan.progress}
                  onChange={(value) =>
                    setPlan((prev) => ({ ...prev, progress: value }))
                  }
                />
              )}

              {tab === 'share' && (
                <div className={styles.dataGrid}>
                  <section className={styles.card} aria-labelledby="share-heading">
                    <div className={styles.cardHead}>
                      <div>
                        <p className={styles.kicker}>Private link</p>
                        <h2 id="share-heading" className={styles.cardTitle}>
                          Share your shortlist
                        </h2>
                      </div>
                      <span className={styles.cardIcon} aria-hidden="true">
                        <Share2 size={19} />
                      </span>
                    </div>
                    <p className={styles.cardCopy}>
                      The link contains only the university IDs you picked. It never
                      includes your ORD date, GPA, study-field note or progress.
                    </p>
                    <div className={styles.sharePreview}>
                      <p className={styles.miniLabel}>Included in this link</p>
                      {selectedSchools.length > 0 ? (
                        <div className={styles.chips}>
                          {selectedSchools.map((uni) => (
                            <span key={uni.id} className={styles.chip}>
                              <strong>{uni.id}</strong>
                              <span className={styles.chipName}>{uni.name}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className={styles.help}>No universities selected.</p>
                      )}
                    </div>

                    {activeShareUrl ? (
                      <>
                        <div className={styles.field}>
                          <label className={styles.label} htmlFor="share-url">
                            Your share link
                          </label>
                          <input
                            id="share-url"
                            className={`${styles.control} ${styles.linkInput}`}
                            readOnly
                            value={activeShareUrl}
                            onFocus={(event) => event.currentTarget.select()}
                          />
                        </div>
                        <div className={styles.btnRow}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnPrimary}`}
                            onClick={() => void handleCopyLink()}
                          >
                            <Copy size={17} aria-hidden="true" />
                            Copy link
                          </button>
                          {canNativeShare && (
                            <button
                              type="button"
                              className={styles.btn}
                              onClick={() => void handleNativeShare()}
                            >
                              <Share2 size={17} aria-hidden="true" />
                              Share…
                            </button>
                          )}
                          <a
                            className={styles.btn}
                            href={activeShareUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink size={17} aria-hidden="true" />
                            Preview
                          </a>
                        </div>
                      </>
                    ) : (
                      <>
                        {shareLink && (
                          <p className={styles.help}>
                            Your shortlist changed since that link was made. Create a
                            fresh link to match it.
                          </p>
                        )}
                        <div className={styles.btnRow}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnPrimary}`}
                            onClick={() => void handleCreateShareLink()}
                            disabled={selectedSchools.length === 0}
                          >
                            <Share2 size={17} aria-hidden="true" />
                            {shareLink ? 'Create new link' : 'Create share link'}
                          </button>
                        </div>
                      </>
                    )}

                    {shareMessage && (
                      <p className={styles.statusText} role="status">
                        {shareMessage}
                      </p>
                    )}
                    <p className={styles.finePrint}>
                      <ShieldCheck size={15} aria-hidden="true" />
                      <span>
                        Recipients see a shortlist preview and can clone those choices
                        into their own local plan.
                      </span>
                    </p>
                  </section>

                  <div className={styles.stack}>
                    <section className={styles.card} aria-labelledby="backup-heading">
                      <div className={styles.cardHead}>
                        <div>
                          <p className={styles.kicker}>Local backup</p>
                          <h2 id="backup-heading" className={styles.cardTitle}>
                            Keep a copy
                          </h2>
                        </div>
                        <span className={styles.cardIcon} aria-hidden="true">
                          <Download size={19} />
                        </span>
                      </div>
                      <p className={styles.cardCopy}>
                        Download a versioned JSON backup of your answers and progress,
                        or restore one you saved earlier. Backup files include personal
                        plan data, so keep them private.
                      </p>
                      <div className={styles.btnRow}>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary}`}
                          onClick={handleDownloadBackup}
                        >
                          <Download size={17} aria-hidden="true" />
                          Download backup
                        </button>
                        <label className={`${styles.btn} ${styles.fileButton}`}>
                          <Upload size={17} aria-hidden="true" />
                          Restore backup
                          <input
                            className={styles.srOnly}
                            type="file"
                            accept="application/json,.json"
                            onChange={(event) => void handleRestore(event)}
                          />
                        </label>
                      </div>
                      {restoreError && (
                        <p className={styles.errorText} role="alert">
                          <AlertTriangle size={14} aria-hidden="true" />
                          <span>{restoreError}</span>
                        </p>
                      )}
                      {restoreMessage && (
                        <p className={styles.statusText} role="status">
                          {restoreMessage}
                        </p>
                      )}
                    </section>

                    <section
                      className={`${styles.card} ${styles.dangerCard}`}
                      aria-labelledby="reset-heading"
                    >
                      <div className={styles.cardHead}>
                        <div>
                          <p className={styles.kicker}>Privacy control</p>
                          <h2 id="reset-heading" className={styles.cardTitle}>
                            Clear this device
                          </h2>
                        </div>
                        <span
                          className={`${styles.cardIcon} ${styles.cardIconDanger}`}
                          aria-hidden="true"
                        >
                          <RotateCcw size={19} />
                        </span>
                      </div>
                      {!confirmReset ? (
                        <>
                          <p className={styles.cardCopy}>
                            Remove your answers and progress from this browser. This
                            cannot be undone unless you downloaded a backup first.
                          </p>
                          <div className={styles.btnRow}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnDanger}`}
                              onClick={() => setConfirmReset(true)}
                            >
                              <RotateCcw size={17} aria-hidden="true" />
                              Reset all local data
                            </button>
                          </div>
                        </>
                      ) : (
                        <div
                          className={styles.confirmBox}
                          role="group"
                          aria-label="Confirm local data reset"
                        >
                          <p className={styles.cardCopy}>
                            This permanently clears your local plan. Download a backup
                            first if you want to keep it.
                          </p>
                          <div className={styles.btnRow}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnDanger}`}
                              onClick={handleReset}
                            >
                              <RotateCcw size={17} aria-hidden="true" />
                              Yes, clear everything
                            </button>
                            <button
                              type="button"
                              className={styles.btn}
                              onClick={() => setConfirmReset(false)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                      <p className={styles.finePrint}>
                        <ShieldCheck size={15} aria-hidden="true" />
                        <span>
                          No account, no analytics, no server sync. Share links exclude
                          ORD, GPA, notes and progress by design.
                        </span>
                      </p>
                    </section>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  )
}

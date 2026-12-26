'use client'

import DateField from '../DateField'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, ClipboardCheck, Copy, Download, ExternalLink, LayoutDashboard,
  Pencil, RotateCcw, Share2, ShieldCheck, Upload, X } from 'lucide-react'
import { download } from '../download'
import Returning from '../returning/Returning'
import { diffDays, formatDisplayDate as displayDate, isValidIsoDate as isIsoDate, singaporeToday } from '../../lib/dates'
import { schoolsFor } from '../../lib/qualifications'
import { universities } from '../../lib/data'
import { readShare, share } from '../../lib/export'
import {
  ALL_SCHOOL_IDS,
  createDefaultPlan,
  datesInRange,
  isPlanDate,
  parsePlan,
  planEnvelopeSchema,
  qualificationSchema,
  sanitizeAnswers,
  type Answers,
  type GpaBand,
  type NsStatus,
  type PlanState,
  type Qualification,
} from '../../lib/plan'
import { useSync } from '../../lib/sync/client'
import type { Uni } from '../../lib/types'
import Overview from '../overview/Overview'
import Progress, { progressSchema } from '../progress/Progress'
import SyncPanel from './SyncPanel'
import styles from './Workspace.module.css'

const STORAGE_KEY = 'ordinary.plan.v1'

const BACKUP_MAX_BYTES = 1_000_000

const STATUS_OPTIONS: { value: NsStatus; label: string }[] = [
  { value: 'Serving', label: 'Serving now' },
  { value: 'Awaiting', label: 'Awaiting enlistment' },
  { value: 'Completed', label: 'Completed NS' },
]

const STATUS_PREVIEW: Record<NsStatus, string> = { Serving: 'Currently serving NS', Awaiting: 'Awaiting enlistment', Completed: 'NS completed' }

const GPA_OPTIONS: { value: GpaBand; label: string }[] = [
  { value: 'not_provided', label: 'Prefer not to say' },
  { value: '4.0+', label: '4.0 and above' },
  { value: '3.5-3.99', label: '3.5 – 3.99' },
  { value: '3.0-3.49', label: '3.0 – 3.49' },
  { value: 'below-3.0', label: 'Below 3.0' },
]

const tabs = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'progress', label: 'Progress', icon: ClipboardCheck },
  { id: 'share', label: 'Share & data', icon: Share2 },
] as const
type Tab = typeof tabs[number]['id']

const interests = [
  { key: 'early', title: 'Early admissions', short: 'Early admissions', help: 'Early rounds or opening windows where a university offers them.' },
  { key: 'aptitude', title: 'Aptitude-based admissions (ABA)', short: 'Aptitude-based',
    help: 'Portfolios, interviews or tests where a university offers them.' },
  { key: 'scholarship', title: 'Scholarships & financial aid', short: 'Scholarships & aid', help: 'Scholarship and aid deadlines relevant to you.' },
] as const

type IncomingShare = { ids: string[]; invalid: boolean }
type ShareLink = { url: string; ids: string[] }

function academicYear(intakeYear: number): string {
  return `${intakeYear}/${String((intakeYear + 1) % 100).padStart(2, '0')}`
}

function yearOptions(start: number, end: number, include: number): number[] {
  const values = new Set<number>()
  for (let year = start; year <= end; year += 1) values.add(year)
  values.add(include)
  return Array.from(values).sort((a, b) => a - b)
}

function clearHash(): void {
  if (typeof window === 'undefined') return
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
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

function RouteStop({ done, label, value, note }: { done?: boolean; label: string; value: string; note: string }) {
  return (
    <li className={done ? `${styles.routeStop} ${styles.routeStopDone}` : styles.routeStop}>
      <span className={styles.routeDot} aria-hidden="true" />
      <p className={styles.routeLabel}>{label}</p>
      <p className={styles.routeValue}>{value}</p>
      <p className={styles.routeNote}>{note}</p>
    </li>
  )
}

export default function Workspace() {
  const [today, setToday] = useState(singaporeToday)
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
  const [resetError, setResetError] = useState('')
  const [syncGeneration, setSyncGeneration] = useState(0)
  const initializedRef = useRef(false)
  const skipNextSaveRef = useRef(false)
  // Undefined means the previous plan could not be read or safely quarantined.
  const lastSaved = useRef<string | null | undefined>(undefined)

  const sync = useSync({
    ready: hydrated,
    blocked: editing || !!storageError,
    plan,
    apply: (next: PlanState, commitMetadata: () => boolean) => {
      if (editing || storageError || lastSaved.current === undefined) return false
      const raw = JSON.stringify(next)
      let previousRaw: string | null
      try {
        previousRaw = window.localStorage.getItem(STORAGE_KEY)
        if (previousRaw !== lastSaved.current) {
          lastSaved.current = undefined
          setStorageError('Another tab changed the plan. Saving paused. Back up this tab and reload.')
          return false
        }
        window.localStorage.setItem(STORAGE_KEY, raw)
      } catch {
        return false // Plan write failed; metadata untouched so retry can still work.
      }
      let committed = false
      try { committed = commitMetadata() } catch { committed = false }
      if (!committed) {
        try {
          if (previousRaw === null) window.localStorage.removeItem(STORAGE_KEY)
          else window.localStorage.setItem(STORAGE_KEY, previousRaw)
        } catch {
          lastSaved.current = undefined
          setStorageError('Could not restore the local plan after a failed sync save. Saving is paused; download a backup before leaving this page.')
        }
        return false
      }
      lastSaved.current = raw
      replacePlan(next, true)
      setSyncGeneration((generation) => generation + 1)
      return true
    },
  })
  const saved = sync.saved
  const markSyncRecovery = sync.markRecovery
  const markSyncBaseline = sync.baseline
  const savedRef = useRef(saved)
  const syncConfigured = sync.enabled || sync.linked || sync.broken
  useEffect(() => {
    savedRef.current = saved
  }, [saved])

  useEffect(() => {
    const refresh = () => setToday(singaporeToday())
    const interval = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  useEffect(()=>{
    function previewShare(){
      const hash = window.location.hash
      if (!hash.startsWith('#share=')) return setIncomingShare(null)
      const params = new URLSearchParams(hash.replace(/^#/, ''))
      if (params.has('sync') || hash.startsWith('#sync')) return setIncomingShare(null)
      const ids=readShare(hash,ALL_SCHOOL_IDS)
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
      let needsRecovery = false

      try {
        savedRaw = window.localStorage.getItem(STORAGE_KEY)
        lastSaved.current = savedRaw
      } catch {
        warnings.push('This browser blocked local storage, so your plan will only last for this visit.')
      }

      if (savedRaw !== null) {
        try {
          const stored = planEnvelopeSchema.parse(JSON.parse(savedRaw))
          const progress = progressSchema.safeParse(stored.progress)
          needsRecovery = !progress.success
          if (!progress.success) warnings.push("Saved progress couldn't be read and was reset.")
          const answers = sanitizeAnswers(stored.answers, stored.onboarded)
          if (!datesInRange(answers)) {
            needsRecovery = true
            if (!isPlanDate(answers.enlistment)) answers.enlistment = ''
            if (answers.ord && !isPlanDate(answers.ord)) {
              answers.ord = ''
              answers.ordUnknown = false
            }
            stored.onboarded = false
            stored.step = 0
            warnings.push('Review your service dates. Dates outside 2000 through 2100 were cleared.')
          }
          if (stored.onboarded && !answers.schools.length) {
            stored.onboarded = false
            stored.step = 1
            warnings.push('Choose a university again. None of the saved choices are available.')
          } else if (answers.schools.length !== stored.answers.schools.length) {
            warnings.push('Some saved university choices were unavailable and have been updated.')
          }
          nextPlan = { ...stored, answers, progress: progress.success ? progress.data : progressSchema.parse({}) }
        } catch {
          needsRecovery = true
          warnings.push("We couldn't read your saved plan, so we started fresh.")
        }
      }

      markSyncBaseline(JSON.stringify(nextPlan))
      const hash = window.location.hash
      if (hash) {
        const params = new URLSearchParams(hash.replace(/^#/, ''))
        const ordParam = params.get('ord')
        const shareParam = params.get('share')
        // The sync hook owns #sync links, including any mixed with ord/share.
        const hasSyncParam = params.has('sync') || hash.startsWith('#sync')

        if (!hasSyncParam && ordParam !== null && shareParam === null) {
          if (isPlanDate(ordParam)) {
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
                    : nextPlan.answers.nsStatus === 'Awaiting' ? 'Awaiting' : 'Serving',
              },
            }
          } else {
            warnings.push("The ORD date in that link wasn't valid, so it wasn't applied.")
          }
          clearHash()
        }

        if (!hasSyncParam && shareParam !== null) {
          const shared = readShare(hash, ALL_SCHOOL_IDS)
          if (shared && shared.length > 0) {
            setIncomingShare({ ids: shared, invalid: false })
          } else {
            setIncomingShare({ ids: [], invalid: true })
          }
        }
      }

      if (needsRecovery && savedRaw !== null) {
        try {
          window.localStorage.setItem(STORAGE_KEY + '.recovery', savedRaw)
        } catch {
          lastSaved.current = undefined
        }
      }
      // Compromised or missing local storage on a linked device must never auto-upload default/recovered data.
      if ((needsRecovery || savedRaw === null) && !markSyncRecovery()) lastSaved.current = undefined
      if (lastSaved.current === undefined) {
        setStorageError('Local saving is paused to protect existing data. Download a backup before leaving this page.')
      }
      setPlan(nextPlan)
      if (warnings.length > 0) setNotice(warnings.join(' '))
      setHydrated(true)
    })
  }, [today, markSyncRecovery, markSyncBaseline])

  useEffect(() => {
    if (!hydrated || editing || !datesInRange(plan.answers) || lastSaved.current === undefined) return
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false
      return
    }
    let stored = false
    try {
      if (window.localStorage.getItem(STORAGE_KEY) !== lastSaved.current) {
        lastSaved.current = undefined
        queueMicrotask(() => setStorageError('Another tab changed the plan. Saving paused. Back up this tab and reload.'))
        return
      }
      const raw = JSON.stringify(plan)
      window.localStorage.setItem(STORAGE_KEY, raw)
      lastSaved.current = raw
      stored = true
      queueMicrotask(()=>setStorageError(''))
    } catch {
      queueMicrotask(()=>setStorageError('Local saving failed. Download a backup before leaving this page.'))
    }
    if (stored) savedRef.current(plan)
  }, [hydrated, plan, editing])

  const answers = plan.answers
  const selectedSchools = useMemo<Uni[]>(
    () => schoolsFor(answers.qualification).filter((uni) => answers.schools.includes(uni.id)),
    [answers.schools,answers.qualification],
  )
  const selectedKey = selectedSchools.map((uni) => uni.id).join('|')

  const effectiveOrd = !answers.ordUnknown && isPlanDate(answers.ord) ? answers.ord : ''
  const effectiveStatus: NsStatus =
    answers.nsStatus === 'Completed' || (effectiveOrd !== '' && effectiveOrd <= today)
      ? 'Completed'
      : answers.nsStatus
  const daysToOrd = diffDays(today, effectiveOrd)
  const ordUnknownLabel = answers.nsStatus === 'Completed' ? "I don't remember my exact ORD date" : "I don't know my ORD date yet"

  let enlistmentError = ''
  if (answers.nsStatus !== 'Completed' && answers.enlistment) {
    if (!isPlanDate(answers.enlistment)) {
      enlistmentError = 'Enter an enlistment date from 2000 through 2100.'
    } else if (answers.nsStatus === 'Serving' && answers.enlistment > today) {
      enlistmentError = 'That enlistment date is in the future. Choose Awaiting enlistment if you have not enlisted yet.'
    } else if (answers.nsStatus === 'Awaiting' && answers.enlistment < today) {
      enlistmentError = 'That enlistment date has passed. Choose Serving if you have already enlisted.'
    }
  }

  let ordError = ''
  if (!answers.ordUnknown) {
    if (!answers.ord) {
      ordError = `Enter your ORD date, or select “${ordUnknownLabel}”.`
    } else if (!isPlanDate(answers.ord)) {
      ordError = 'Enter an ORD date from 2000 through 2100.'
    } else if (answers.nsStatus === 'Completed' && answers.ord > today) {
      ordError = 'That ORD date is in the future. Choose Serving or Awaiting enlistment, or update the date.'
    } else if (answers.nsStatus !== 'Completed' && answers.ord <= today) {
      ordError = 'This ORD date has arrived or passed. Set your NS status to Completed.'
    } else if (
      answers.nsStatus !== 'Completed' && answers.enlistment && isIsoDate(answers.enlistment) &&
      answers.ord <= answers.enlistment
    ) {
      ordError = 'ORD must be after your enlistment date.'
    }
  }

  const schoolError = answers.schools.length === 0 ? 'Choose at least one university so we can build your plan.' : ''
  const stepInvalid = plan.step === 0 ? Boolean(ordError || enlistmentError) : Boolean(schoolError)
  const gradYearOptions = yearOptions(todayYear - 6, todayYear + 6, answers.gradYear)
  const intakeYearOptions = yearOptions(todayYear, todayYear + 6, answers.intakeYear)
  const activeShareUrl = shareLink && shareLink.ids.join('|') === selectedKey ? shareLink.url : ''
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  function updateAnswers(patch: Partial<Answers>): void {
    setPlan(prev => {
      const answers = { ...prev.answers, ...patch }
      if (answers.nsStatus === 'Completed' && !isPlanDate(answers.enlistment)) answers.enlistment = ''
      return { ...prev, answers }
    })
  }

  function handleOrdChange(ord: string) {
    updateAnswers({ ord, ordUnknown: false, ...(isPlanDate(ord) && ord <= today && { nsStatus: 'Completed' }) })
  }

  function handleUnknownChange(ordUnknown: boolean) {
    updateAnswers({ ordUnknown, ...(ordUnknown && { ord: '' }) })
  }

  function toggleSchool(id: string): void {
    const next = answers.schools.includes(id) ? answers.schools.filter((school) => school !== id) : [...answers.schools, id]
    updateAnswers({ schools: ALL_SCHOOL_IDS.filter((school) => next.includes(school)) })
  }

  function handlePrimary(): void {
    if (plan.step === 1 && (ordError || enlistmentError)) {
      setPlan(prev => ({ ...prev, step: 0 }))
      return
    }
    if (stepInvalid) return
    if (plan.step === 0) {
      setPlan((prev) => ({ ...prev, step: 1 }))
      return
    }
    setPlan((prev) => ({
      ...prev,
      onboarded: true,
      step: 0,
      answers: { ...prev.answers, fields: prev.answers.fields.trim(), ord: prev.answers.ordUnknown ? '' : prev.answers.ord },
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
    setPlan((prev) => ({ ...prev, answers: { ...prev.answers, schools: [...ids] } }))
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
    setShareMessage(copied ? 'Link copied to clipboard.' : 'Could not copy automatically. Select the link above and copy it.')
  }

  async function handleNativeShare(): Promise<void> {
    if (!activeShareUrl || typeof navigator.share !== 'function') return
    try {
      await navigator.share({ title: 'ORDinary shortlist', text: 'My university shortlist on ORDinary', url: activeShareUrl })
      setShareMessage('Shared.')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShareMessage('Sharing was unavailable. Copy the link instead.')
    }
  }

  function handleDownloadBackup(): void {
    try {
      const payload = { app: 'ordinary', exportedAt: new Date().toISOString(), ...plan }
      const json = JSON.stringify(payload)
      if (new Blob([json]).size > BACKUP_MAX_BYTES) {
        setRestoreMessage('')
        return setRestoreError('This plan exceeds the 1 MB restore limit. Shorten notes or tasks before downloading.')
      }
      download(`ordinary-plan-${today}.json`, json, 'application/json')
      setRestoreError('')
      setRestoreMessage('Backup downloaded. It includes personal plan data, so keep it private.')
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
    if (file.size > BACKUP_MAX_BYTES) return setRestoreError('That backup is larger than 1 MB and was not restored.')
    let text: string
    let raw: unknown
    try {
      text = await file.text()
    } catch {
      return setRestoreError('Could not read that file. Try again.')
    }
    try {
      raw = JSON.parse(text)
    } catch {
      return setRestoreError('That file is not valid JSON, so nothing changed.')
    }
    let restored: PlanState
    try {
      restored = parsePlan(raw)
    } catch (error) {
      return setRestoreError(error instanceof Error ? error.message : 'That file is not a valid ORDinary backup or uses an unsupported version.')
    }
    const confirmMessage = sync.linked
      ? 'Replace this device’s current plan and progress with the backup? This device is synced, so the restored plan will also replace your Private Sync Link copy.'
      : 'Replace this device’s current plan and progress with the backup?'
    if(!window.confirm(confirmMessage))return
    replacePlan(restored)
    setNotice('Backup loaded. Check any storage warning before leaving this page.')
  }

  function replacePlan(next: PlanState, background = false) {
    previousPlan.current = null
    setPlan(next)
    setEditing(false)
    if (!background) {
      setTab('overview')
      setIncomingShare(null)
      setShareLink(null)
      setShareMessage('')
      clearHash()
    }
    setRestoreError('')
    setRestoreMessage('')
    setConfirmReset(false)
    setResetError('')
  }

  function handleReset(): void {
    setResetError('')
    if (!sync.unlink()) {
      setResetError('Could not unlink this device, so nothing was deleted. Try again.')
      return
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY+'.recovery')
      window.localStorage.removeItem(STORAGE_KEY)
      lastSaved.current = null
      setStorageError('')
    } catch {
      lastSaved.current = undefined
      setStorageError('Storage access blocked. Clear site data in your browser to remove any saved copy.')
    }
    skipNextSaveRef.current = true
    replacePlan(createDefaultPlan(today))
    setNotice('Plan reset. Check any storage warning above.')
  }

  // The build and the initial browser render can fall in different Singapore years.
  if (!hydrated) return <main className={styles.page} aria-busy="true">Loading your plan…</main>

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
  const activeInterestLabels = interests.filter(item => answers[item.key]).map(item => item.short)

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        {incomingShare && (
          <section className={styles.sharedBanner} aria-label="Shared shortlist preview">
            <div className={styles.sharedBody}>
              <span className={styles.sharedIcon} aria-hidden="true">
                {incomingShare.invalid ? (
                  <AlertTriangle size={16} />
                ) : (
                  <Share2 size={16} />
                )}
              </span>
              <div className={styles.sharedCopyWrap}>
                <p className={styles.kicker}>Shared with you</p>
                <h2 className={styles.sharedTitle}>
                  {incomingShare.invalid
                    ? "This share link can't be opened"
                    : `${incomingShare.ids.length} ${ incomingShare.ids.length === 1 ? 'university' : 'universities' } shared`}
                </h2>
                {incomingShare.invalid ? (
                  <p className={styles.sharedCopy}>It may be incomplete, tampered with, or contain no universities available in this version.</p>
                ) : (
                  <>
                    <p className={styles.sharedCopy}>
                      Only this shortlist travelled in the link. ORD dates, grades,
                      notes and progress were never included. {plan.onboarded ? 'Cloning adds schools to your shortlist.' : 'Cloning replaces your draft shortlist.'}
                    </p>
                    <div className={styles.chips}>
                      {universities.filter((uni) => incomingShare.ids.includes(uni.id))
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
                <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={cloneShared}>
                  <Check size={16} aria-hidden="true" />
                  Clone these schools
                </button>
              )}
              <button type="button" className={styles.btn} onClick={dismissShared}>{incomingShare.invalid ? 'Dismiss' : 'Not now'}</button>
            </div>
          </section>
        )}

        {notice && (
          <div className={`${styles.notice} ${styles.noticeInfo}`} role="status">
            <span className={styles.noticeCopy}><CheckCircle2 size={16} aria-hidden="true" /><span>{notice}</span></span>
            <button type="button" className={styles.iconButton} onClick={() => setNotice('')} aria-label="Dismiss message">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {storageError && (
          <div className={`${styles.notice} ${styles.noticeWarn}`} role="alert">
            <span className={styles.noticeCopy}><AlertTriangle size={16} aria-hidden="true" /><span>{storageError}</span></span>
          </div>
        )}

        {sync.status && (
          <div className={`${styles.notice} ${styles.noticeInfo}`} role="status">
            <span className={styles.noticeCopy}><ShieldCheck size={16} aria-hidden="true" /><span>{sync.status}</span></span>
          </div>
        )}

        {sync.conflict && (
          <section className={`${styles.notice} ${styles.noticeWarn} ${styles.syncConflict}`} role="alert" aria-label="Sync conflict">
            <span className={styles.noticeCopy}>
              <AlertTriangle size={16} aria-hidden="true" />
              <span>This device and your synced copy have different changes. Choose which plan to keep before syncing continues.</span>
            </span>
            <div className={styles.btnRow}>
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => sync.loadCloud()} disabled={sync.busy}>
                Load newer cloud plan
              </button>
              <button type="button" className={styles.btn} onClick={() => sync.keepLocal()} disabled={sync.busy}>
                Keep this device&apos;s plan
              </button>
            </div>
          </section>
        )}

        {showOnboarding ? (
          <>
            <header className={styles.onboardHead}>
              <p className={styles.kicker}>Step {plan.step + 1} of 2</p>
              <h1 className={styles.title}>{plan.step === 0 ? 'Your NS timeline' : 'Your university shortlist'}</h1>
              <p className={styles.lede}>
                {plan.step === 0
                  ? 'Use your qualification and service dates to check when you can start university.'
                  : 'Choose which universities and opportunities to track. You can change these later.'}
              </p>
            </header>

            <div className={styles.onboardGrid}>
              <form
                className={styles.formCard} key={plan.step}
                onSubmit={(event) => {
                  event.preventDefault()
                  handlePrimary()
                }}
                noValidate
              >
                <div className={styles.stepper}>
                  <span className={`${styles.stepItem} ${ plan.step === 0 ? styles.stepActive : styles.stepDone }`}>
                    <span className={styles.stepNumber} aria-hidden="true">{plan.step === 0 ? '1' : <Check size={16} />}</span>
                    <span>About you</span>
                  </span>
                  <span className={styles.stepLine} aria-hidden="true" />
                  <span className={`${styles.stepItem} ${ plan.step === 1 ? styles.stepActive : '' }`}>
                    <span className={styles.stepNumber} aria-hidden="true">2</span>
                    <span>Shortlist &amp; interests</span>
                  </span>
                </div>

                {plan.step === 0 ? (
                  <>
                    <div className={styles.fieldGrid}>
                      <div className={styles.field}>
                        <label className={styles.label} htmlFor="qualification">Qualification</label>
                        <select id="qualification" className={styles.control} value={answers.qualification}
                          onChange={(event) => updateAnswers({ qualification: event.target.value as Qualification }) }>
                          {qualificationSchema.options.map((qualification) => (
                            <option key={qualification} value={qualification}>{qualification==='A-Level'?'Singapore A-Level':qualification}</option>
                          ))}
                        </select>
                        {answers.qualification !== 'Polytechnic Diploma' && (
                          <p className={styles.help}>
                           {answers.qualification==='A-Level'?'Singapore-Cambridge GCE A-Level. Some openings depend on results release.':answers.qualification==='IB'?'Check the exam session on each university’s IB page before applying.':'We can track your shortlist and NS milestones. Application dates for this qualification are unavailable.'}
                          </p>
                        )}
                      </div>

                      <div className={styles.field}>
                        <label className={styles.label} htmlFor="gradYear">Graduation year</label>
                        <select id="gradYear" className={styles.control} value={answers.gradYear}
                          onChange={(event) => updateAnswers({ gradYear: Number(event.target.value) }) }>
                          {gradYearOptions.map((year) => (
                            <option key={year} value={year}>{year}</option>
                          ))}
                        </select>
                      </div>

                      <fieldset className={`${styles.field} ${styles.fieldFull} ${styles.fieldset}`}>
                        <legend className={styles.label}>NS status</legend>
                        <div className={styles.segmented}>
                          {STATUS_OPTIONS.map((option) => (
                            <label key={option.value}
                              className={`${styles.segment} ${ answers.nsStatus === option.value ? styles.segmentActive : '' }`}>
                              <input className={styles.radio} type="radio" name="nsStatus" value={option.value}
                                checked={answers.nsStatus === option.value} onChange={() => updateAnswers({ nsStatus: option.value }) } />
                              <span>{option.label}</span>
                            </label>
                          ))}
                        </div>
                        <p className={styles.help}>Your status helps us check which dates apply to you.</p>
                      </fieldset>

                      {answers.nsStatus !== 'Completed' && (
                        <div className={styles.field}>
                          <label className={styles.label} htmlFor="enlistment">
                            Enlistment date{' '}
                            <span className={styles.optional}>Optional</span>
                          </label>
                          <DateField id="enlistment" value={answers.enlistment}
                            onChange={enlistment => updateAnswers({ enlistment })}
                            aria-invalid={enlistmentError ? true : undefined}
                            aria-describedby={ enlistmentError ? 'enlistment-error' : undefined } />
                          {enlistmentError && (
                            <p id="enlistment-error" className={styles.errorText} role="alert">
                              <AlertTriangle size={16} aria-hidden="true" />
                              <span>{enlistmentError}</span>
                            </p>
                          )}
                        </div>
                      )}

                      <div className={`${styles.field} ${ answers.nsStatus === 'Completed' ? styles.fieldFull : '' }`}>
                        <label className={styles.label} htmlFor="ord">ORD date</label>
                        <DateField id="ord" value={answers.ord}
                          onChange={handleOrdChange} aria-invalid={ordError ? true : undefined}
                          aria-describedby={ordError ? 'ord-error' : 'ord-help'} />
                        <label className={styles.inlineCheck}>
                          <input type="checkbox" checked={answers.ordUnknown} onChange={(event) => handleUnknownChange(event.target.checked) } />
                          <span>{ordUnknownLabel}</span>
                        </label>
                        {ordError ? (
                          <p id="ord-error" className={styles.errorText} role="alert">
                            <AlertTriangle size={16} aria-hidden="true" />
                            <span>{ordError}</span>
                          </p>
                        ) : (
                          <p id="ord-help" className={styles.help}>
                            All dates use Singapore time.
                          </p>
                        )}
                      </div>
                    </div>

                    <p className={styles.formNote}>
                      <ShieldCheck size={16} aria-hidden="true" />
                      <span>{syncConfigured
                        ? 'Your answers stay in this browser unless you use Private Sync, which syncs your full plan end-to-end encrypted across devices. Read-only share links never include it.'
                        : 'Your answers stay in this browser. They are never sent to a server and are not included in share links.'}</span>
                    </p>
                  </>
                ) : (
                  <>
                    <fieldset className={styles.fieldset}>
                      <legend className={styles.label}>Interested universities</legend>
                      <div className={styles.fieldsetBar}>
                        <span className={styles.help}>Choose at least one.</span>
                        <div className={styles.miniActions}>
                          <button type="button" className={styles.linkBtn} onClick={() => updateAnswers({ schools: [...ALL_SCHOOL_IDS] }) }
                            disabled={answers.schools.length === ALL_SCHOOL_IDS.length}>
                            Select all
                          </button>
                          <span className={styles.miniDivider} aria-hidden="true">·</span>
                          <button type="button" className={styles.linkBtn} onClick={() => updateAnswers({ schools: [] })}
                            disabled={answers.schools.length === 0}>
                            Clear
                          </button>
                          <span className={styles.countBadge}>{answers.schools.length} selected</span>
                        </div>
                      </div>
                      <div className={styles.schoolGrid}>
                        {universities.map((uni) => {
                          const checked = answers.schools.includes(uni.id)
                          return (
                            <label key={uni.id} className={`${styles.schoolRow} ${ checked ? styles.schoolRowActive : '' }`}>
                              <input className={styles.checkInput} type="checkbox" checked={checked} onChange={() => toggleSchool(uni.id)} />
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
                          <AlertTriangle size={16} aria-hidden="true" />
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
                        <input id="fields" className={styles.control} type="text" maxLength={160}
                          placeholder="e.g. Engineering, Business, Computing" value={answers.fields}
                          onChange={(event) => updateAnswers({ fields: event.target.value }) } />
                        <p className={styles.help}>{syncConfigured
                          ? 'A quick note for yourself. Stays in this browser unless you use Private Sync, which includes it end-to-end encrypted. Never included in read-only share links.'
                          : 'A quick note for yourself. Kept on this device and never shared.'}</p>
                      </div>

                      <div className={styles.field}>
                        <label className={styles.label} htmlFor="intakeYear">Preferred intake year</label>
                        <select id="intakeYear" className={styles.control} value={answers.intakeYear}
                          onChange={(event) => updateAnswers({ intakeYear: Number(event.target.value) }) }>
                          {intakeYearOptions.map((year) => (
                            <option key={year} value={year}>{year} · AY{academicYear(year)}</option>
                          ))}
                        </select>
                        <p className={styles.help}>
                          For AY2027/28, choose 2027. Final matriculation depends on
                          official dates and NS requirements.
                        </p>
                      </div>

                      <fieldset className={`${styles.fieldset} ${styles.fieldFull}`}>
                        <legend className={styles.label}>Also keep in view{' '}<span className={styles.optional}>Optional</span></legend>
                        <div className={styles.toggleGrid}>
                          {interests.map(({ key, title, help }) => (
                            <label key={key} className={`${styles.checkRow} ${answers[key] ? styles.checkRowActive : ''}`}>
                              <input className={styles.checkInput} type="checkbox" checked={answers[key]}
                                onChange={event => updateAnswers({ [key]: event.target.checked })} />
                              <span className={styles.checkCopy}>
                                <span className={styles.checkTitle}>{title}</span>
                                <span className={styles.checkHelp}>{help}</span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>

                      {answers.qualification==='Polytechnic Diploma' && (<div className={`${styles.field} ${styles.fieldFull}`}>
                        <label className={styles.label} htmlFor="gpaBand">GPA band <span className={styles.optional}>Optional</span></label>
                        <select id="gpaBand" className={styles.control} value={answers.gpaBand}
                          onChange={(event) => updateAnswers({ gpaBand: event.target.value as GpaBand }) }>
                          {GPA_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                        <p className={styles.help}>{syncConfigured
                          ? 'Only a band, never an exact score. Stays in this browser unless you use Private Sync, which includes it end-to-end encrypted. Never included in read-only share links.'
                          : 'Only a band, never an exact score. It stays on this device and is never included in share links.'}</p>
                      </div>)}
                    </div>
                  </>
                )}

                <div className={styles.formActions}>
                  <div className={styles.actionLeft}>
                    {plan.step === 1 && (
                      <button type="button" className={styles.btn} onClick={() => setPlan((prev) => ({ ...prev, step: 0 })) }>
                        <ArrowLeft size={16} aria-hidden="true" />
                        Back
                      </button>
                    )}
                    {plan.onboarded && (
                      <button type="button" className={styles.linkBtn} onClick={cancelEditing}>Back to my plan</button>
                    )}
                  </div>
                  <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={stepInvalid}>
                    {plan.step === 0 ? (
                      <>
                        Continue
                        <ArrowRight size={16} aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        {plan.onboarded ? 'Save and view plan' : 'See my plan'}
                        <Check size={16} aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              <aside className={styles.preview} aria-label="Live plan preview">
                <p className={styles.previewKicker}>Your timeline</p>
                {daysToOrd === null ? (
                  <>
                    <p className={styles.previewCountdown} key={effectiveOrd}>ORD date pending</p>
                    <p className={styles.previewLead}>Add your ORD date to see your countdown.</p>
                  </>
                ) : (
                  <>
                    <p className={styles.previewCountdown} key={effectiveOrd}>{countdownText}</p>
                    <p className={styles.previewLead}>{effectiveOrd ? displayDate(effectiveOrd) : ''}{daysToOrd < 0 ? ' · ORD has passed' : ''}</p>
                  </>
                )}

                <ol className={styles.previewRoute}>
                  <RouteStop done label="Applications" value="Apply for AY2027/28"
                    note="Application windows open at different times for each university." />
                  <RouteStop done={effectiveStatus === 'Completed'} label="National Service" value={STATUS_PREVIEW[effectiveStatus]}
                    note={ordRouteNote} />
                  <RouteStop label="Matriculation" value={`Target intake ${answers.intakeYear}`}
                    note="Confirm reporting dates and NS requirements with your university." />
                </ol>

                <hr className={styles.previewDivider} />
                <p className={styles.routeLabel}>Shortlist · {selectedSchools.length} of {universities.length}</p>
                {selectedSchools.length > 0 ? (
                  <div className={styles.previewChips}>
                    {selectedSchools.map((uni) => (
                      <span key={uni.id} className={styles.previewChip}>{uni.id}</span>
                    ))}
                  </div>
                ) : (
                  <p className={styles.routeNote}>No universities selected yet.</p>
                )}

                {(answers.fields.trim() || activeInterestLabels.length > 0) && (
                  <>
                    <hr className={styles.previewDivider} />
                    {answers.fields.trim() && (
                      <p className={styles.routeNote}>Fields: {answers.fields.trim()}</p>
                    )}
                    {activeInterestLabels.length > 0 && (
                      <p className={styles.routeNote}>Tracking: {activeInterestLabels.join(' · ')}</p>
                    )}
                  </>
                )}

                <p className={styles.previewFine}>Preview only. Always check official university pages before acting on a date.</p>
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
                    <CalendarDays size={16} aria-hidden="true" />
                    <span>ORD <strong>{effectiveOrd ? displayDate(effectiveOrd) : 'Unknown'}</strong></span>
                  </span>
                  <span className={styles.metaChip}>
                    <span>NS <strong>{effectiveStatus}</strong></span>
                  </span>
                  <span className={styles.metaChip}>
                    <span>Target <strong>{answers.intakeYear}</strong></span>
                  </span>
                  <span className={styles.metaChip}>
                    <span><strong>{selectedSchools.length}</strong>{' '}{selectedSchools.length === 1 ? 'university' : 'universities'}</span>
                  </span>
                </div>
              </div>
              <div className={styles.shellActions}>
                <button type="button" className={styles.btn} onClick={startEditing}><Pencil size={16} aria-hidden="true" />Edit answers</button>
                <button type="button" className={styles.btn} onClick={() => setTab('share')}>
                  <Share2 size={16} aria-hidden="true" />
                  Share plan
                </button>
              </div>
            </header>

            <nav className={styles.tabs} aria-label="Workspace sections">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" className={`${styles.tab} ${tab === id ? styles.tabActive : ''}`}
                  aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>

            <div className={styles.tabPanel} key={tab}>
              {tab==='overview' && <Returning schools={selectedSchools} ord={effectiveOrd} today={today}
                accepted={selectedSchools.filter(u=>['Accepted','Reserved'].includes(plan.progress.unis[u.id]?.status)).map(u=>u.id)}
                done={Object.entries(plan.progress.checklist).filter(([k,v])=>k.startsWith('return:')&&v.done).map(([k])=>k.slice(7))}
                onChange={ids=>{
                  const now=new Date().toISOString()
                  setPlan(prev=>{
                    const checklist={...prev.progress.checklist}
                    for(const id of Object.keys(checklist))if(id.startsWith('return:')&&!ids.includes(id.slice(7)))delete checklist[id]
                    for (const id of ids) {
                      const key = 'return:' + id
                      if (!checklist[key]?.done) checklist[key] = { done: true, doneAt: now }
                    }
                    return {...prev,progress:{...prev.progress,checklist}}
                  })
                }}/>}
              {tab === 'overview' && (
                <Overview key={answers.qualification+selectedKey} fundingFirst={answers.scholarship} tracked={plan.progress.unis}
                  schools={selectedSchools} ord={effectiveOrd} status={effectiveStatus} today={today} />
              )}

              {tab === 'progress' && (
                <Progress key={`${answers.qualification}${selectedKey}:${syncGeneration}`} schools={selectedSchools} today={today} value={plan.progress}
                  onChange={(value) => setPlan((prev) => ({ ...prev, progress: value })) } />
              )}

              {tab === 'share' && (
                <div className={styles.shareTab}>
                  {syncConfigured && (
                    <SyncPanel
                      linked={sync.linked || sync.broken}
                      busy={sync.busy}
                      paused={sync.paused}
                      conflict={sync.conflict}
                      link={sync.enabled ? sync.link : ''}
                      copyText={copyText}
                      onEnable={() => { sync.enable() }}
                      onUnlink={() => sync.unlink()}
                      onRotate={() => { sync.rotate() }}
                    />
                  )}
                  <div className={styles.dataGrid}>
                  <section className={styles.card} aria-labelledby="share-heading">
                    <div>
                      <p className={styles.panelLabel}>Read-only shortlist link</p>
                      <h2 id="share-heading" className={styles.cardTitle}>Share your shortlist</h2>
                    </div>
                    <p className={styles.cardCopy}>
                      This read-only link contains only the university IDs you picked. It never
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
                          <label className={styles.label} htmlFor="share-url">Your share link</label>
                          <input id="share-url" className={`${styles.control} ${styles.linkInput}`} readOnly value={activeShareUrl}
                            onFocus={(event) => event.currentTarget.select()} />
                        </div>
                        <div className={styles.btnRow}>
                          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => void handleCopyLink()}>
                            <Copy size={16} aria-hidden="true" />
                            Copy link
                          </button>
                          {canNativeShare && (
                            <button type="button" className={styles.btn} onClick={() => void handleNativeShare()}>
                              <Share2 size={16} aria-hidden="true" />
                              Share…
                            </button>
                          )}
                          <a className={styles.btn} href={activeShareUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink size={16} aria-hidden="true" />
                            Preview
                          </a>
                        </div>
                      </>
                    ) : (
                      <>
                        {shareLink && (
                          <p className={styles.help}>Your shortlist changed since that link was made. Create a fresh link to match it.</p>
                        )}
                        <div className={styles.btnRow}>
                          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => void handleCreateShareLink()}
                            disabled={selectedSchools.length === 0}>
                            <Share2 size={16} aria-hidden="true" />
                            {shareLink ? 'Create new link' : 'Create share link'}
                          </button>
                        </div>
                      </>
                    )}

                    {shareMessage && (
                      <p className={styles.statusText} role="status">{shareMessage}</p>
                    )}
                    <p className={styles.finePrint}>
                      <ShieldCheck size={16} aria-hidden="true" />
                      <span>Anyone with the link can copy the shortlist into their own plan.</span>
                    </p>
                  </section>

                  <div className={styles.stack}>
                    <section className={styles.card} aria-labelledby="backup-heading">
                      <h2 id="backup-heading" className={styles.cardTitle}>Back up your plan</h2>
                      <p className={styles.cardCopy}>
                        Save your answers and progress in a JSON file or restore a previous backup. Keep the file private.
                      </p>
                      <div className={styles.btnRow}>
                        <button type="button" className={styles.btn} onClick={handleDownloadBackup}>
                          <Download size={16} aria-hidden="true" />
                          Download backup
                        </button>
                        <label className={`${styles.btn} ${styles.fileButton}`}>
                          <Upload size={16} aria-hidden="true" />
                          Restore backup
                          <input className={styles.srOnly} type="file" accept="application/json,.json"
                            onChange={(event) => void handleRestore(event)} />
                        </label>
                      </div>
                      {restoreError && (
                        <p className={styles.errorText} role="alert"><AlertTriangle size={16} aria-hidden="true" /><span>{restoreError}</span></p>
                      )}
                      {restoreMessage && (
                        <p className={styles.statusText} role="status">{restoreMessage}</p>
                      )}
                    </section>

                    <section className={`${styles.card} ${styles.dangerCard}`} aria-labelledby="reset-heading">
                      <h2 id="reset-heading" className={styles.cardTitle}>Delete this plan</h2>
                      {!confirmReset ? (
                        <>
                          <p className={styles.cardCopy}>
                            Remove your answers and progress from this browser. This
                            cannot be undone unless you downloaded a backup first.{syncConfigured && ' Any Private Sync link is unlinked first.'}
                          </p>
                          <div className={styles.btnRow}>
                            <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => { setResetError(''); setConfirmReset(true) }}>
                              <RotateCcw size={16} aria-hidden="true" />
                              Reset all local data
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className={styles.confirmBox} role="group" aria-label="Confirm local data reset">
                          <p className={styles.cardCopy}>
                            This permanently clears your local plan.{syncConfigured && ' It also unlinks Private Sync if this device is linked.'} Download a backup first if you want to keep it.
                          </p>
                          {resetError && (
                            <p className={styles.errorText} role="alert"><AlertTriangle size={16} aria-hidden="true" /><span>{resetError}</span></p>
                          )}
                          <div className={styles.btnRow}>
                            <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={handleReset}>
                              <RotateCcw size={16} aria-hidden="true" />
                              Yes, clear everything
                            </button>
                            <button type="button" className={styles.btn} onClick={() => { setResetError(''); setConfirmReset(false) }}>Cancel</button>
                          </div>
                        </div>
                      )}
                      <p className={styles.finePrint}>
                        <ShieldCheck size={16} aria-hidden="true" />
                        <span>{syncConfigured
                          ? 'No account, no analytics. Private Sync is optional and end-to-end encrypted; read-only share links exclude ORD, GPA, notes and progress by design.'
                          : 'No account, no analytics, no server sync. Share links exclude ORD, GPA, notes and progress by design.'}</span>
                      </p>
                    </section>
                  </div>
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

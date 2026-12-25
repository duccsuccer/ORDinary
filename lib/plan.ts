// Shared planner schema and validation. Keep Zod jitless for the app's CSP.
import { z } from 'zod'
import { progressSchema, type ProgressState } from '../app/progress/Progress'
import { universities } from './data'
import { isValidIsoDate as isIsoDate } from './dates'
import { qualifications } from './qualifications'
import { SCHEMA_VERSION } from './sync/protocol'

z.config({ jitless: true })

export const ALL_SCHOOL_IDS = universities.map((uni) => uni.id)

const nsStatusSchema = z.enum(['Serving', 'Awaiting', 'Completed'])
export type NsStatus = z.infer<typeof nsStatusSchema>

export const qualificationSchema = z.enum([...qualifications, 'Other qualification'])
export type Qualification = z.infer<typeof qualificationSchema>

const gpaBandSchema = z.enum(['not_provided', '4.0+', '3.5-3.99', '3.0-3.49', 'below-3.0'])
export type GpaBand = z.infer<typeof gpaBandSchema>

export function isPlanDate(value: string) {
  return isIsoDate(value) && value >= '2000-01-01' && value <= '2100-12-31'
}

const isoDateString = z.string().refine((value) => value === '' || isIsoDate(value), 'Enter a valid date.')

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

export type Answers = z.infer<typeof answersSchema>

export function datesInRange({ ord, enlistment }: Answers) {
  return (!ord || isPlanDate(ord)) && (!enlistment || isPlanDate(enlistment))
}

export const planEnvelopeSchema = z.object({
  version: z.literal(SCHEMA_VERSION),
  onboarded: z.boolean(),
  step: z.number().int().min(0).max(1),
  answers: answersSchema,
  progress: z.unknown(),
})

const backupFileSchema = planEnvelopeSchema.extend({
  app: z.literal('ordinary').optional(),
  exportedAt: z.string().optional(),
  answers: answersSchema.refine(datesInRange),
})

export type PlanState = z.infer<typeof planEnvelopeSchema> & { progress: ProgressState }

export function sanitizeAnswers(input: Answers, onboarded: boolean): Answers {
  const schools = ALL_SCHOOL_IDS.filter(id => input.schools.includes(id))
  const ordUnknown = input.ordUnknown || (input.ord === '' && onboarded)
  return {
    ...input,
    schools,
    ordUnknown,
    ord: ordUnknown ? '' : input.ord,
    fields: input.fields.slice(0, 160),
  }
}

export function createDefaultPlan(today: string): PlanState {
  const year = Number(today.slice(0, 4))
  return {
    version: SCHEMA_VERSION, onboarded: false, step: 0,
    answers: {
      qualification: 'Polytechnic Diploma', gradYear: year, intakeYear: 2027, gpaBand: 'not_provided',
      nsStatus: 'Serving', enlistment: '', ord: '', ordUnknown: true, schools: [...ALL_SCHOOL_IDS],
      fields: '', early: false, aptitude: false, scholarship: false,
    },
    progress: progressSchema.parse({}),
  }
}

// Throws on invalid input. Messages match the backup restore guards.
export function parsePlan(input: unknown): PlanState {
  const parsed = backupFileSchema.safeParse(input)
  if (!parsed.success) throw new Error('That file is not a valid ORDinary backup or uses an unsupported version.')
  const progress = progressSchema.safeParse(parsed.data.progress)
  if (!progress.success) throw new Error('That backup has invalid progress data, so nothing changed.')
  if (!parsed.data.answers.schools.some(id => ALL_SCHOOL_IDS.includes(id))) {
    throw new Error('That backup has no available universities, so nothing changed.')
  }
  return {
    version: parsed.data.version,
    onboarded: parsed.data.onboarded,
    step: parsed.data.step,
    answers: sanitizeAnswers(parsed.data.answers, parsed.data.onboarded),
    progress: progress.data,
  }
}

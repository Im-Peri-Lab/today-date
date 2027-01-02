import { z } from 'zod'
import { activityCreateSchema, placeCreateSchema } from '@/lib/schemas/itemCreate'

/** 에이전트가 정할 수 있는 상태. none 은 024 이전 항목의 표시라 되돌릴 수 없다. */
const AGENT_INFO_STATUSES = ['pending', 'verified', 'not_applicable'] as const
const ALL_INFO_STATUSES = ['none', ...AGENT_INFO_STATUSES] as const

/**
 * 에이전트 링크 전용 — http·https 만. 앱의 isValidReferenceUrl 은 javascript: 도 통과시키는데,
 * 에이전트는 외부 웹페이지의 지시에 속을 수 있으므로 누르면 실행되는 링크가 저장되면 안 된다.
 */
const httpUrl = z
  .string()
  .max(2000, '링크가 너무 길어요.')
  .refine((v) => {
    if (!/^https?:\/\/[^\s\\]+$/i.test(v)) return false
    try {
      const url = new URL(v)
      // `https://은행.com@나쁜곳` 처럼 눈에 보이는 주소와 실제 주소가 다른 링크를 막는다.
      return /^https?:$/.test(url.protocol) && !url.username && !url.password
    } catch {
      return false
    }
  }, 'http:// 또는 https:// 로 시작하는 링크만 보낼 수 있어요.')
  .nullish()

const isoDate = z.iso.date({ error: 'YYYY-MM-DD 형식의 실제 날짜여야 해요.' }).nullish()
const note = z.string().max(500, '500자 이하로 보내 주세요.').nullish()

const CLOCK_SKEW_MS = 5 * 60_000

const enrichmentShape = {
  /** 0=일 … 6=토. null=모름, []=정기 휴무 없음 */
  closed_weekdays: z
    .array(z.number().int().min(0).max(6), { error: '0(일)~6(토) 숫자 배열이어야 해요.' })
    .max(7)
    .transform((days) => Array.from(new Set(days)).sort())
    .nullish(),
  hours_note: note,
  irregular_closure_note: note,
  reservation_url: httpUrl,
  reservation_note: note,
  parking_note: note,
  price_note: note,
  ends_on: isoDate,
  info_source_url: httpUrl,
  info_checked_at: z.iso
    .datetime({ offset: true, error: '시간대가 있는 ISO 8601 시각이어야 해요.' })
    .refine((v) => new Date(v).getTime() <= Date.now() + CLOCK_SKEW_MS, '미래 시각은 보낼 수 없어요.')
    .nullish(),
  info_status: z
    .enum(AGENT_INFO_STATUSES, { error: `${AGENT_INFO_STATUSES.join(' / ')} 중 하나여야 해요.` })
    .optional(),
}

export const ENRICHMENT_FIELDS = Object.keys(enrichmentShape)

const agentOnlyShape = {
  reference_url: httpUrl,
  planned_at: isoDate,
  ...enrichmentShape,
  idempotency_key: z
    .string()
    .regex(/^[\x21-\x7e]{8,200}$/, '공백 없는 영문·숫자·기호 8~200자여야 해요.'),
  /** 비슷한 항목 목록을 사용자에게 보여 주고 "그래도 저장"을 확인받았다는 표시 */
  user_confirmed_similar: z.boolean().optional(),
}

// strictObject — couple_id·created_by·status 처럼 받지 않는 값은 조용히 버리지 않고 400 으로 알린다.
export const agentActivityCreateSchema = z.strictObject({
  ...activityCreateSchema.shape,
  ...agentOnlyShape,
})
export const agentPlaceCreateSchema = z.strictObject({
  ...placeCreateSchema.shape,
  ...agentOnlyShape,
})
export const agentEnrichSchema = z.strictObject(enrichmentShape)

export const agentListQuerySchema = z.strictObject({
  info_status: z
    .string()
    .transform((v) => v.split(','))
    .pipe(
      z.array(z.enum(ALL_INFO_STATUSES, { error: `${ALL_INFO_STATUSES.join(' / ')} 중에서 골라 주세요.` }))
    )
    .optional(),
  planned: z.enum(['true', 'false'], { error: 'true 또는 false 여야 해요.' }).optional(),
  planned_from: isoDate,
  planned_to: isoDate,
})

export interface FieldProblems {
  missing: string[]
  invalid: { field: string; message: string }[]
}

const isBlank = (v: unknown) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)

/**
 * 검증하고 문제를 항목별로 모은다. 첫 오류만 돌려주면 에이전트가 하나씩 고치며 여러 번 묻게 되므로
 * 빠진 필수값(missing)과 잘못된 값(invalid)을 한 번에 알려 준다. 빈 문자열·공백·빈 배열·null 도 빠진 값이다.
 */
export function parseAgentInput<T extends z.ZodObject>(
  schema: T,
  input: unknown,
  required: readonly string[] = []
): { ok: true; data: z.infer<T> } | ({ ok: false } & FieldProblems) {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, missing: [...required], invalid: [{ field: '(body)', message: 'JSON 객체여야 해요.' }] }
  }
  const body: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    const v = typeof value === 'string' ? value.trim() : value
    // 선택 항목의 빈 문자열은 "값 없음"으로 통일한다.
    body[key] = v === '' ? null : v
  }

  const missing = required.filter((key) => isBlank(body[key]))
  const invalid: FieldProblems['invalid'] = []
  const parsed = schema.safeParse(body)
  for (const issue of parsed.error?.issues ?? []) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) invalid.push({ field: key, message: '보낼 수 없는 항목이에요.' })
      continue
    }
    const field = String(issue.path[0] ?? '(body)')
    if (missing.includes(field) || invalid.some((i) => i.field === field)) continue
    invalid.push({ field, message: issue.message })
  }
  // 날짜·시간 짝 규칙(§ applyPlannedTimeRule)을 다른 문제와 함께 알린다.
  if ('planned_time' in schema.shape && !isBlank(body.planned_time) && isBlank(body.planned_at)) {
    missing.push('planned_at')
  }

  if (missing.length > 0 || invalid.length > 0 || !parsed.success) return { ok: false, missing, invalid }
  return { ok: true, data: parsed.data }
}

/** verified 는 출처와 확인 시각이 있어야 한다(DB CHECK 와 같은 규칙). 빠진 항목 이름을 돌려준다. */
export function missingForVerified(row: {
  info_status?: string | null
  info_source_url?: string | null
  info_checked_at?: string | null
}): string[] {
  if (row.info_status !== 'verified') return []
  return (['info_source_url', 'info_checked_at'] as const).filter((key) => !row[key])
}

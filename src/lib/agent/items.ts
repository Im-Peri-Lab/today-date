import { NextRequest } from 'next/server'
import type { z } from 'zod'
import { getSupabaseClient } from '@/lib/supabase/client'
import { agentJson, withAgent, type AgentScope } from '@/lib/agent/auth'
import {
  ENRICHMENT_FIELDS,
  agentActivityCreateSchema,
  agentEnrichSchema,
  agentListQuerySchema,
  agentPlaceCreateSchema,
  missingForVerified,
  parseAgentInput,
  type FieldProblems,
} from '@/lib/agent/schemas'
import { isSimilarItem } from '@/lib/agent/similar'
import { readJsonBody } from '@/lib/api/validation'
import { INVALID_CATEGORY_MESSAGE, getUncategorizedId } from '@/lib/data/categories'
import { orderByListRule, sortWishlistRows } from '@/lib/data/listOrder'
import { toHHmm, todayKstIso } from '@/lib/date'

/** 토큰당 하루(KST) 등록 한도. DB 트리거 agent_insert_guard(024)와 같은 값이어야 한다. */
export const AGENT_DAILY_LIMIT = 30

type ItemTable = 'activities' | 'places'
/** 두 트랙 등록 본문의 공통부 — 나머지 칸은 검증된 그대로 저장한다. */
type CreateInput = Record<string, unknown> & {
  title: string
  idempotency_key: string
  location?: string | null
  area?: string
  category_id?: string | null
  info_status?: string
  info_source_url?: string | null
  info_checked_at?: string | null
  user_confirmed_similar?: boolean
}
type Row = Record<string, unknown> & { id: string; created_at: string }

const TRACKS = {
  activities: {
    type: 'activity',
    categoryTable: 'activity_categories',
    createSchema: agentActivityCreateSchema as z.ZodObject,
    required: ['title', 'location_type', 'duration_bucket', 'idempotency_key'],
    columns: ['location_type', 'duration_bucket', 'time_of_day'],
  },
  places: {
    type: 'place',
    categoryTable: 'place_categories',
    createSchema: agentPlaceCreateSchema as z.ZodObject,
    required: ['title', 'area', 'meal_times', 'idempotency_key'],
    columns: ['area', 'meal_times'],
  },
} as const

/** 응답에 싣는 공통 컬럼. 별점·후기·커플·토큰·멱등 키는 여기에 넣지 않는다. */
const COMMON_COLUMNS = [
  'id', 'title', 'status', 'category_id', 'location', 'memo', 'reference_url',
  'planned_at', 'planned_time', ...ENRICHMENT_FIELDS, 'created_at', 'updated_at',
]

const columnsOf = (table: ItemTable) => [...COMMON_COLUMNS, ...TRACKS[table].columns]
const selectOf = (table: ItemTable) => columnsOf(table).join(',')

/** 정해진 컬럼만 골라 담는다 — select 가 넓어져도 새는 값이 없게 한 번 더 거른다. */
function toAgentItem(table: ItemTable, row: Row) {
  const item: Record<string, unknown> = { type: TRACKS[table].type }
  for (const column of columnsOf(table)) item[column] = row[column] ?? null
  if (item.planned_time) item.planned_time = toHHmm(item.planned_time as string)
  return item
}

const fieldError = ({ missing, invalid }: FieldProblems) =>
  agentJson(
    {
      error:
        missing.length > 0
          ? '빠진 필수 항목이 있어요. 추측해서 채우지 말고 사용자에게 물어봐 주세요.'
          : '값이 올바르지 않은 항목이 있어요.',
      code: missing.length > 0 ? 'missing_fields' : 'invalid_fields',
      missing,
      invalid,
    },
    400
  )

const notFound = () => agentJson({ error: '항목을 찾을 수 없습니다.', code: 'not_found' }, 404)

const invalidJson = () =>
  agentJson({ error: '요청 본문이 올바른 JSON 형식이 아닙니다.', code: 'invalid_json' }, 400)

/** 멱등 키로 이미 만든 항목. 키는 액티비티·다이닝을 통틀어 하나다. */
async function findByKey(coupleId: string, key: string) {
  const supabase = getSupabaseClient()
  for (const table of ['activities', 'places'] as const) {
    const { data, error } = await supabase
      .from(table)
      .select(selectOf(table))
      .eq('couple_id', coupleId)
      .eq('idempotency_key', key)
      .maybeSingle()
    if (error) throw error
    if (data) return toAgentItem(table, data as unknown as Row)
  }
  return null
}

/** 고른 카테고리(숨기지 않은 우리 커플 것) 또는 미분류. 남의 것·없는 것·숨긴 것은 모두 null. */
async function resolveCategory(table: ItemTable, scope: AgentScope, id?: string | null) {
  const { categoryTable } = TRACKS[table]
  if (!id) return { ok: true as const, id: await getUncategorizedId(categoryTable, scope.coupleId) }
  const { data, error } = await getSupabaseClient()
    .from(categoryTable)
    .select('id')
    .eq('id', id)
    .eq('couple_id', scope.coupleId)
    .eq('is_hidden', false)
    .maybeSingle()
  if (error) throw error
  return data ? { ok: true as const, id: data.id as string } : { ok: false as const }
}

async function countToday(scope: AgentScope): Promise<number> {
  const since = new Date(`${todayKstIso()}T00:00:00+09:00`).toISOString()
  const counts = await Promise.all(
    (['activities', 'places'] as const).map(async (table) => {
      const { count, error } = await getSupabaseClient()
        .from(table)
        .select('id', { count: 'exact', head: true })
        .eq('created_via_token', scope.tokenId)
        .gte('created_at', since)
      if (error) throw error
      return count ?? 0
    })
  )
  return counts[0] + counts[1]
}

function dailyLimit() {
  const nextMidnight = new Date(`${todayKstIso()}T00:00:00+09:00`).getTime() + 86_400_000
  const seconds = Math.max(1, Math.ceil((nextMidnight - Date.now()) / 1000))
  return agentJson(
    { error: `하루에 ${AGENT_DAILY_LIMIT}건까지 등록할 수 있어요.`, code: 'daily_limit' },
    429,
    { 'Retry-After': String(seconds) }
  )
}

/** `/api/agent/activities`·`/api/agent/places` 의 공용 구현. 삭제와 제목·메모·상태·예정일 수정은 없다. */
export function createAgentItemRoutes(table: ItemTable) {
  const track = TRACKS[table]
  const path = `/api/agent/${table}`

  const GET = withAgent<unknown>(`[GET ${path}]`, async (req: NextRequest, scope) => {
    const parsed = parseAgentInput(
      agentListQuerySchema,
      Object.fromEntries(req.nextUrl.searchParams)
    )
    if (!parsed.ok) return fieldError(parsed)
    const { info_status, planned, planned_from, planned_to } = parsed.data

    let query = getSupabaseClient()
      .from(table)
      .select(selectOf(table))
      .eq('couple_id', scope.coupleId)
      .eq('status', 'wishlist')
    if (info_status) query = query.in('info_status', info_status)
    if (planned === 'true') query = query.not('planned_at', 'is', null)
    if (planned === 'false') query = query.is('planned_at', null)
    if (planned_from) query = query.gte('planned_at', planned_from)
    if (planned_to) query = query.lte('planned_at', planned_to)

    const { data, error } = await orderByListRule(query, 'wishlist')
    if (error) throw error
    const rows = sortWishlistRows((data ?? []) as unknown as Row[], todayKstIso())
    return agentJson({ data: rows.map((row) => toAgentItem(table, row)) })
  })

  const POST = withAgent<unknown>(`[POST ${path}]`, async (req: NextRequest, scope) => {
    const body = await readJsonBody(req)
    if (!body.ok) return invalidJson()
    const parsed = parseAgentInput(track.createSchema, body.body, track.required)
    if (!parsed.ok) return fieldError(parsed)
    const { user_confirmed_similar, ...input } = parsed.data as CreateInput
    const missing = missingForVerified(input)
    if (missing.length > 0) return fieldError({ missing, invalid: [] })

    const replay = async () => {
      const existing = await findByKey(scope.coupleId, input.idempotency_key)
      return existing ? agentJson({ data: existing, created: false }) : null
    }
    const existing = await replay()
    if (existing) return existing

    const category = await resolveCategory(table, scope, input.category_id)
    if (!category.ok) {
      return agentJson({ error: INVALID_CATEGORY_MESSAGE, code: 'invalid_category' }, 400)
    }

    const supabase = getSupabaseClient()
    if (user_confirmed_similar !== true) {
      const { data, error } = await supabase
        .from(table)
        .select(`id,title,status,location,idempotency_key${table === 'places' ? ',area' : ''}`)
        .eq('couple_id', scope.coupleId)
        .in('status', ['wishlist', 'visited'])
        .order('created_at', { ascending: false })
      if (error) throw error
      const candidates = (data ?? []) as unknown as {
        id: string; title: string; status: string; location: string | null
        area?: string | null; idempotency_key: string | null
      }[]
      // 동시에 온 같은 요청이 그 사이 저장됐으면 "비슷한 항목"이 아니라 바로 그 항목이다.
      if (candidates.some((c) => c.idempotency_key === input.idempotency_key)) {
        const saved = await replay()
        if (saved) return saved
      }
      const similar = candidates
        .filter((c) => isSimilarItem(input, c))
        .map(({ id, title, status }) => ({ id, title, status }))
      if (similar.length > 0) {
        return agentJson(
          {
            error: '비슷한 항목이 있어 저장하지 않았어요. 사용자에게 확인해 주세요.',
            code: 'similar_items',
            similar,
          },
          409
        )
      }
    }

    if ((await countToday(scope)) >= AGENT_DAILY_LIMIT) return dailyLimit()

    const { data, error } = await supabase
      .from(table)
      .insert({
        ...input,
        category_id: category.id,
        info_status: input.info_status ?? 'pending',
        // 소유자·넣은 사람·등록 경로는 토큰에서만 정한다.
        couple_id: scope.coupleId,
        created_by: scope.userId,
        created_via_token: scope.tokenId,
      })
      .select(selectOf(table))
      .single()

    if (error) {
      // 같은 키의 요청이 먼저 저장됐다면 유니크 충돌이든 한도 초과든 그 항목을 돌려준다.
      const limited = error.message?.includes('agent_daily_limit')
      if (error.code === '23505' || limited) {
        const saved = await replay()
        if (saved) return saved
      }
      if (limited) return dailyLimit()
      throw error
    }
    return agentJson({ data: toAgentItem(table, data as unknown as Row), created: true }, 201)
  })

  const PATCH = withAgent<{ params: Promise<{ id: string }> }>(
    `[PATCH ${path}/[id]]`,
    async (req, scope, { params }) => {
      const { id } = await params
      const body = await readJsonBody(req)
      if (!body.ok) return invalidJson()
      const parsed = parseAgentInput(agentEnrichSchema, body.body)
      if (!parsed.ok) return fieldError(parsed)
      const patch = parsed.data
      if (Object.keys(patch).length === 0) {
        return fieldError({ missing: [], invalid: [{ field: '(body)', message: '바꿀 내용이 없어요.' }] })
      }

      // 남의 것·없는 것·다녀온 것·형식이 틀린 id 는 모두 같은 404 다.
      if (!UUID.test(id)) return notFound()
      const supabase = getSupabaseClient()
      const { data: current, error: readError } = await supabase
        .from(table)
        .select('info_status,info_source_url,info_checked_at')
        .eq('id', id)
        .eq('couple_id', scope.coupleId)
        .eq('status', 'wishlist')
        .maybeSingle()
      if (readError) throw readError
      if (!current) return notFound()

      const missing = missingForVerified({ ...current, ...patch })
      if (missing.length > 0) return fieldError({ missing, invalid: [] })

      const { data, error } = await supabase
        .from(table)
        .update(patch)
        .eq('id', id)
        .eq('couple_id', scope.coupleId)
        .eq('status', 'wishlist')
        .select(selectOf(table))
        .maybeSingle()
      if (error) {
        // 읽고 쓰는 사이 다른 요청이 출처를 지운 경우 — DB CHECK 가 막는다.
        if (error.code === '23514') {
          return fieldError({ missing: ['info_source_url', 'info_checked_at'], invalid: [] })
        }
        throw error
      }
      if (!data) return notFound()
      return agentJson({ data: toAgentItem(table, data as unknown as Row) })
    }
  )

  return { GET, POST, PATCH }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

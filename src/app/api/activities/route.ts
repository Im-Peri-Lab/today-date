import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSupabaseClient } from '@/lib/supabase/client'
import {
  getUncategorizedId,
  isCategoryOwnedByCouple,
  INVALID_CATEGORY_MESSAGE,
} from '@/lib/data/categories'
import { requireCoupleScope } from '@/lib/auth/coupleScope'
import { orderByListRule, sortWishlistRows } from '@/lib/data/listOrder'
import { todayKstIso } from '@/lib/date'
import { readJsonBody, zodErrorResponse } from '@/lib/api/validation'
import {
  apiTitleSchema,
  apiCategoryIdSchema,
  apiLocationSchema,
  apiMemoSchema,
  apiReferenceUrlSchema,
  apiPlannedAtSchema,
  apiPlannedTimeSchema,
  applyPlannedTimeRule,
  apiListQueryBase,
  splitCommaIds,
} from '@/lib/schemas/apiFields'
import { reportError } from '@/lib/observability'

const createSchema = z.object({
  title: apiTitleSchema,
  category_id: apiCategoryIdSchema,
  location_type: z.enum(['indoor', 'outdoor'], {
    error: '실내/실외를 선택해 주세요.',
  }),
  duration_bucket: z.enum(['half', 'full', 'overnight'], {
    error: '소요시간을 선택해 주세요.',
  }),
  time_of_day: z.enum(['day', 'night', 'any']).optional().default('any'),
  location: apiLocationSchema,
  memo: apiMemoSchema,
  reference_url: apiReferenceUrlSchema,
  planned_at: apiPlannedAtSchema,
  planned_time: apiPlannedTimeSchema,
})

const listQuerySchema = z.object({
  ...apiListQueryBase,
  duration_bucket: z.enum(['half', 'full', 'overnight']).optional(),
  time_of_day: z.enum(['day', 'night', 'any']).optional(),
  location_type: z.enum(['indoor', 'outdoor']).optional(),
})

export async function GET(req: NextRequest) {
  try {
    const parsedQuery = listQuerySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams)
    )
    if (!parsedQuery.success) return zodErrorResponse(parsedQuery.error)
    const { status, category_id, duration_bucket, time_of_day, location_type, q, planned_only } =
      parsedQuery.data

    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    const supabase = getSupabaseClient()
    let query = supabase
      .from('activities')
      .select('*, category:activity_categories(id,name,icon,icon_key,color)')
      .eq('couple_id', scope.coupleId)
      .eq('status', status)

    // 다녀온 곳: 다녀온 날짜 최신순, 같으면 마지막 수정 최신순 / 위시리스트: 아래에서 3그룹 재정렬.
    // 규칙은 § lib/data/listOrder.ts 한 곳에 있다.
    // 방문예정만(위시리스트 전용): 예정일 있는 행만(정렬 규칙은 같고 "예정 없음" 그룹만 빠진다).
    const plannedOnly = status === 'wishlist' && planned_only === 'true'
    query = orderByListRule(query, status)
    if (plannedOnly) query = query.not('planned_at', 'is', null)

    const ids = splitCommaIds(category_id)
    if (ids.length > 1) query = query.in('category_id', ids)
    else if (ids.length === 1) query = query.eq('category_id', ids[0])
    if (duration_bucket) query = query.eq('duration_bucket', duration_bucket)
    if (time_of_day) query = query.eq('time_of_day', time_of_day)
    if (location_type) query = query.eq('location_type', location_type)
    if (q) {
      const term = q.replace(/[%,]/g, ' ')
      query = query.or(`title.ilike.%${term}%,memo.ilike.%${term}%`)
    }

    const { data: rows, error } = await query
    if (error) throw error
    const data = status === 'wishlist' && rows ? sortWishlistRows(rows, todayKstIso()) : rows

    return NextResponse.json({ data })
  } catch (err) {
    reportError('[GET /api/activities]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const bodyResult = await readJsonBody(req)
    if (!bodyResult.ok) return bodyResult.response
    const result = createSchema.safeParse(bodyResult.body)
    if (!result.success) return zodErrorResponse(result.error)
    // 날짜·시간 짝 규칙(021) — 날짜 지우기면 시간도 지우고, 날짜 없이 시간만 오면 거부.
    const paired = applyPlannedTimeRule(result.data)
    if (!paired.ok) return NextResponse.json({ error: paired.error }, { status: 400 })

    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    const supabase = getSupabaseClient()
    // couple_id 는 세션값으로만 정한다. createSchema 에 couple_id 가 없어 Zod 가
    // 클라이언트가 보낸 값을 이미 떨어내지만, 소유자를 세션에서 채운다는 사실이
    // 스키마 동작에 의존해 보이지 않게 여기서 한 번 더 명시한다.
    const payload = { ...paired.data, couple_id: scope.coupleId }

    // 카테고리는 이 커플 것만 허용한다 — 남의 커플 id 는 없는 id 와 같은 응답으로 거부.
    if (payload.category_id) {
      if (!(await isCategoryOwnedByCouple('activity_categories', payload.category_id, scope.coupleId))) {
        return NextResponse.json({ error: INVALID_CATEGORY_MESSAGE }, { status: 400 })
      }
    } else {
      payload.category_id = await getUncategorizedId('activity_categories', scope.coupleId)
    }

    // 빈 문자열 URL 처리
    if (payload.reference_url === '') payload.reference_url = null

    const { data, error } = await supabase
      .from('activities')
      .insert(payload)
      .select('*, category:activity_categories(id,name,icon,icon_key,color)')
      .single()

    if (error) throw error

    return NextResponse.json({ data }, { status: 201 })
  } catch (err) {
    reportError('[POST /api/activities]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

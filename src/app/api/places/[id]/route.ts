import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getPlaceById } from '@/lib/data/places'
import { isRowOwnedByCouple } from '@/lib/data/ownership'
import { getSupabaseClient } from '@/lib/supabase/client'
import { isCategoryOwnedByCouple, INVALID_CATEGORY_MESSAGE } from '@/lib/data/categories'
import { requireCoupleScope } from '@/lib/auth/coupleScope'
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
  apiStatusSchema,
  apiVisitedAtSchema,
  apiRatingSchema,
  apiReviewNoteSchema,
} from '@/lib/schemas/apiFields'
import { reportError } from '@/lib/observability'

const patchSchema = z.object({
  title: apiTitleSchema.optional(),
  category_id: apiCategoryIdSchema,
  area: z.string().min(1).optional(),
  location: apiLocationSchema,
  meal_times: z.array(z.enum(['lunch', 'dinner'])).min(1).max(2).optional(),
  memo: apiMemoSchema,
  reference_url: apiReferenceUrlSchema,
  status: apiStatusSchema,
  visited_at: apiVisitedAtSchema,
  planned_at: apiPlannedAtSchema,
  planned_time: apiPlannedTimeSchema,
  rating: apiRatingSchema,
  review_note: apiReviewNoteSchema,
})

type RouteContext = { params: Promise<{ id: string }> }

/** 남의 커플 행과 없는 행에 같은 응답을 준다(§ isRowOwnedByCouple). */
const NOT_FOUND = () =>
  NextResponse.json({ error: '다이닝을 찾을 수 없습니다.' }, { status: 404 })

export async function GET(_req: NextRequest, { params }: RouteContext) {
  const { id } = await params
  try {
    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    const data = await getPlaceById(id, scope.coupleId)
    if (!data) return NOT_FOUND()
    return NextResponse.json({ data })
  } catch (err) {
    reportError('[GET /api/places/[id]]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const { id } = await params
  try {
    const bodyResult = await readJsonBody(req)
    if (!bodyResult.ok) return bodyResult.response
    const result = patchSchema.safeParse(bodyResult.body)
    if (!result.success) return zodErrorResponse(result.error)
    // 날짜·시간 짝 규칙(021) — 날짜 지우기면 시간도 지우고, 날짜 없이 시간만 오면 거부.
    const paired = applyPlannedTimeRule(result.data)
    if (!paired.ok) return NextResponse.json({ error: paired.error }, { status: 400 })

    const payload = { ...paired.data }
    if (payload.reference_url === '') payload.reference_url = null

    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    // 소유권 사전 확인 — couple_id 조건만으로는 0건 변경이 성공으로 응답된다.
    if (!(await isRowOwnedByCouple('places', id, scope.coupleId))) return NOT_FOUND()

    // 카테고리를 바꾸는 요청이면 이 커플 것인지 확인한다(null=카테고리 해제는 통과).
    if (payload.category_id) {
      if (!(await isCategoryOwnedByCouple('place_categories', payload.category_id, scope.coupleId))) {
        return NextResponse.json({ error: INVALID_CATEGORY_MESSAGE }, { status: 400 })
      }
    }

    const supabase = getSupabaseClient()
    const { data, error } = await supabase
      .from('places')
      .update(payload)
      .eq('id', id)
      .eq('couple_id', scope.coupleId)
      .select('*, category:place_categories(id,name,icon,icon_key,color)')
      .single()

    if (error) return NOT_FOUND()
    return NextResponse.json({ data })
  } catch (err) {
    reportError('[PATCH /api/places/[id]]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const { id } = await params
  try {
    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    if (!(await isRowOwnedByCouple('places', id, scope.coupleId))) return NOT_FOUND()

    const supabase = getSupabaseClient()
    const { error } = await supabase
      .from('places')
      .delete()
      .eq('id', id)
      .eq('couple_id', scope.coupleId)

    if (error) return NOT_FOUND()
    return NextResponse.json({ success: true })
  } catch (err) {
    reportError('[DELETE /api/places/[id]]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

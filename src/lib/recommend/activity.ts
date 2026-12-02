import type { SupabaseClient } from '@supabase/supabase-js'
import type { Activity, DurationBucket, TimeOfDay, LocationType } from '@/types'
import { DURATION_LABELS, DURATION_RANK, TIME_OF_DAY_LABELS, LOCATION_TYPE_LABELS } from '@/lib/labels'
import { recommendedIdSets, pickTopWithShuffle } from './shared'

export interface ActivityRecommendInput {
  duration_bucket: DurationBucket
  time_of_day?: TimeOfDay
  location_type?: LocationType
  category_ids?: string[]
  include_visited?: boolean
  /** true면 고른 값보다 더 짧은 일정도 후보에 포함. 기본은 고른 값만(엄격). */
  include_shorter?: boolean
}

export interface ActivityRecommendResult {
  recommendations: Activity[]
  reason: string
  /** 필터 통과 후보 풀 크기(scored.length). 클라이언트의 "다른 추천 보기" 노출 판단용. */
  poolSize: number
}

/** coupleId 필수 — 후보 풀과 추천 이력 모두 세션 커플의 데이터로만 구성한다. */
export async function recommendActivities(
  supabase: SupabaseClient,
  input: ActivityRecommendInput,
  coupleId: string
): Promise<ActivityRecommendResult> {
  const statuses = input.include_visited ? ['wishlist', 'visited'] : ['wishlist']
  const tod: TimeOfDay = input.time_of_day ?? 'any'
  const categoryIds = input.category_ids ?? []

  const { data, error } = await supabase
    .from('activities')
    .select('*, category:activity_categories(id,name,icon,icon_key,color)')
    .eq('couple_id', coupleId)
    .in('status', statuses)
  if (error) throw error

  let pool: Activity[] = (data ?? []) as Activity[]

  // 시간대 필터: day/night면 정확히 일치하거나 'any'인 항목만
  if (tod !== 'any') {
    pool = pool.filter((a) => a.time_of_day === tod || a.time_of_day === 'any')
  }

  // 실내/실외 필터: 값이 필수 필드지만 필터는 선택적 — 미선택 시 전체 노출(area 필터와 동일 관례)
  if (input.location_type) {
    pool = pool.filter((a) => a.location_type === input.location_type)
  }

  // 카테고리 필터 (선택)
  if (categoryIds.length > 0) {
    pool = pool.filter((a) => a.category_id && categoryIds.includes(a.category_id))
  }

  // duration 필터: 기본은 고른 값만(엄격). include_shorter면 더 짧은 일정까지 포함.
  const targetRank = DURATION_RANK[input.duration_bucket]
  pool = pool.filter((a) => {
    if (!a.duration_bucket) return false
    if (a.duration_bucket === input.duration_bucket) return true
    if (!input.include_shorter) return false
    return DURATION_RANK[a.duration_bucket] < targetRank
  })

  const { recentIds, everIds } = await recommendedIdSets(supabase, 'activity', coupleId)

  const scored = pool.map((a) => {
    let score = 0
    // duration은 후보 필터에서 이미 걸렀고, 정확 일치만 약한 가점으로 상위 유지(더 짧음 +0)
    if (a.duration_bucket === input.duration_bucket) score += 3
    if (tod !== 'any') {
      if (a.time_of_day === tod) score += 5
      else if (a.time_of_day === 'any') score += 2
    } else if (a.time_of_day === 'any') {
      score += 2
    }
    if (categoryIds.length > 0 && a.category_id && categoryIds.includes(a.category_id)) score += 3
    if (recentIds.has(a.id)) score -= 2
    if (!everIds.has(a.id)) score += 1
    return { item: a, score }
  })

  const recommendations = pickTopWithShuffle(scored, 5, 3)
  const reason = buildReason(input, recommendations.length)

  return { recommendations, reason, poolSize: scored.length }
}

function buildReason(input: ActivityRecommendInput, count: number): string {
  if (count === 0) {
    return '조건에 맞는 액티비티를 찾지 못했어요.'
  }
  const duration = DURATION_LABELS[input.duration_bucket]
  const tod = input.time_of_day ?? 'any'
  const parts = [duration]
  if (tod !== 'any') parts.push(TIME_OF_DAY_LABELS[tod])
  if (input.location_type) parts.push(LOCATION_TYPE_LABELS[input.location_type])
  if (parts.length > 1) {
    return `${parts.join(' · ')} 조건에 맞는 액티비티예요 💜`
  }
  return `${duration} 동안 즐기기 좋은 액티비티예요 💜`
}

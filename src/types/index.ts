/**
 * 네이밍 용어 매핑 (코드 식별자 ↔ 사용자 노출 라벨)
 * - `place`/`Place` 관련 식별자(테이블 `places`, 라우트 `/places/*`, `/api/places/*`, 타입 `Place`/`PlaceCategory` 등)는
 *   사용자에게는 "다이닝"으로 노출됨(PR #80).
 * - `activity`/`Activity` 관련 식별자는 사용자에게는 "액티비티"로 노출됨(PR #80).
 * - 리네임하지 않은 이유: DB 스키마/URL 브레이킹 리스크. 필요 시 향후 멀티테넌시 재설계와 함께 검토.
 */
export type DurationBucket = 'half' | 'full' | 'overnight'
export type TimeOfDay = 'day' | 'night' | 'any'
export type MealTime = 'lunch' | 'dinner'
export type Status = 'wishlist' | 'visited' | 'archived'
export type LocationType = 'indoor' | 'outdoor'

export interface ActivityCategory {
  id: string
  name: string
  icon: string | null
  /** lucide 아이콘 키(023). NULL 이면 화면이 이름 매핑으로 폴백한다. */
  icon_key?: string | null
  /** 시스템 식별자(023). 'uncategorized'=미분류. */
  system_key?: string | null
  color: string | null
  sort_order: number
  is_default: boolean
  is_hidden: boolean
  created_at: string
}

export interface PlaceCategory {
  id: string
  name: string
  icon: string | null
  /** lucide 아이콘 키(023). NULL 이면 화면이 이름 매핑으로 폴백한다. */
  icon_key?: string | null
  /** 시스템 식별자(023). 'uncategorized'=미분류. */
  system_key?: string | null
  color: string | null
  sort_order: number
  is_default: boolean
  is_hidden: boolean
  created_at: string
}

export interface Activity {
  id: string
  title: string
  category_id: string | null
  duration_bucket: DurationBucket | null
  time_of_day: TimeOfDay
  location_type: LocationType
  location: string | null
  memo: string | null
  reference_url: string | null
  image_urls: string[]
  status: Status
  visited_at: string | null
  /** 방문 종료일(기간 방문). NULL이면 단일 날짜 방문(visited_at만). activities 전용. */
  visited_end_at: string | null
  /** 방문 예정일(위시리스트용, 'YYYY-MM-DD'). 상태가 바뀌어도 보존하며 노출은 status 로 정한다(020). */
  planned_at: string | null
  /** 방문 예정 시작 시간('HH:mm' — DB 는 'HH:mm:ss' 로 돌려줄 수 있음). NULL 이면 종일. planned_at 없이 두지 않는다(021). */
  planned_time: string | null
  rating: number | null
  review_note: string | null
  created_at: string
  updated_at: string
  category?: ActivityCategory | null
}

export interface Place {
  id: string
  title: string
  category_id: string | null
  area: string
  location: string | null
  meal_times: MealTime[]
  memo: string | null
  reference_url: string | null
  image_urls: string[]
  status: Status
  visited_at: string | null
  /** 방문 예정일(위시리스트용). 활동과 동일 규칙(020). */
  planned_at: string | null
  /** 방문 예정 시작 시간('HH:mm' — DB 는 'HH:mm:ss' 로 돌려줄 수 있음). NULL 이면 종일. planned_at 없이 두지 않는다(021). */
  planned_time: string | null
  rating: number | null
  review_note: string | null
  created_at: string
  updated_at: string
  category?: PlaceCategory | null
}

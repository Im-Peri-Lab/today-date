import { getSupabaseClient } from '@/lib/supabase/client'

/** 커플이 소유하는 카테고리 테이블 — 023 이후 couple_id 를 가진다. */
export type CategoryTable = 'activity_categories' | 'place_categories'

/** '미분류'를 찾는 시스템 식별자 — 이름이 아니라 이 값으로 찾는다(023). */
export const UNCATEGORIZED_KEY = 'uncategorized'

/**
 * 이 커플의 '미분류' 카테고리 id. 없으면 null.
 * 이름(미분류)이 아닌 system_key 로 찾으므로 이름을 바꿔도 깨지지 않는다.
 */
export async function getUncategorizedId(
  table: CategoryTable,
  coupleId: string
): Promise<string | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from(table)
    .select('id')
    .eq('couple_id', coupleId)
    .eq('system_key', UNCATEGORIZED_KEY)
    .maybeSingle()

  if (error) throw new Error(`${table} 미분류 조회 실패: ${error.message}`)
  return data?.id ?? null
}

/**
 * category_id 가 이 커플의 카테고리인지. 다른 커플의 id 와 없는 id 는 똑같이 false 다
 * (존재 여부를 알려주지 않기 위해 호출자도 둘을 구분하지 않는다).
 * 조회 실패는 false 로 삼키지 않고 throw — 일시 오류가 "남의 카테고리" 거부로 보이면 안 된다.
 */
export async function isCategoryOwnedByCouple(
  table: CategoryTable,
  id: string,
  coupleId: string
): Promise<boolean> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from(table)
    .select('id')
    .eq('id', id)
    .eq('couple_id', coupleId)
    .maybeSingle()

  if (error) throw new Error(`${table} 소유권 조회 실패: ${error.message}`)
  return data !== null
}

export const INVALID_CATEGORY_MESSAGE = '선택할 수 없는 카테고리예요.'

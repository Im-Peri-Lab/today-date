import { agentJson, withAgent } from '@/lib/agent/auth'
import { getSupabaseClient } from '@/lib/supabase/client'
import type { CategoryTable } from '@/lib/data/categories'

export const dynamic = 'force-dynamic'

async function selectable(table: CategoryTable, coupleId: string) {
  const { data, error } = await getSupabaseClient()
    .from(table)
    .select('id,name')
    .eq('couple_id', coupleId)
    .eq('is_hidden', false)
    .order('sort_order', { ascending: true })
  if (error) throw error
  return (data ?? []).map(({ id, name }) => ({ id, name }))
}

/** 에이전트가 등록할 때 고를 수 있는 이 커플의 카테고리(숨긴 것 제외). */
export const GET = withAgent<unknown>('[GET /api/agent/categories]', async (_req, scope) => {
  const [activity, place] = await Promise.all([
    selectable('activity_categories', scope.coupleId),
    selectable('place_categories', scope.coupleId),
  ])
  return agentJson({ data: { activity, place } })
})

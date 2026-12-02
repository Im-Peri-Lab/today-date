import { NextResponse } from 'next/server'
import { getSupabaseClient } from '@/lib/supabase/client'
import { requireCoupleScope } from '@/lib/auth/coupleScope'
import { reportError } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/** 자기 커플의 카테고리만 반환한다(023 — 카테고리는 커플 소유). */
export async function GET() {
  try {
    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    const supabase = getSupabaseClient()
    const { data, error } = await supabase
      .from('activity_categories')
      .select('id,name,icon,icon_key,system_key,color,sort_order,is_default,is_hidden,created_at')
      .eq('couple_id', scope.coupleId)
      .eq('is_hidden', false)
      .order('sort_order', { ascending: true })

    if (error) throw error
    return NextResponse.json({ data })
  } catch (err) {
    reportError('[GET /api/activity-categories]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

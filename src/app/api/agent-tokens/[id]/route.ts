import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireCoupleScope } from '@/lib/auth/coupleScope'
import { getSupabaseClient } from '@/lib/supabase/client'
import { reportError } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * 폐기 — 커플이면 누구의 토큰이든 폐기할 수 있다. 행은 지우지 않고 시각만 남기며, 에이전트 인증이
 * 요청마다 revoked_at 을 보므로 다음 요청부터 바로 401 이다. 다른 커플 것·없는 것은 똑같이 404.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    const notFound = () =>
      NextResponse.json({ error: '토큰을 찾을 수 없습니다.' }, { status: 404 })
    if (!z.uuid().safeParse(id).success) return notFound()

    const supabase = getSupabaseClient()
    const { data: revoked, error } = await supabase
      .from('agent_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id)
      .eq('couple_id', scope.coupleId)
      .is('revoked_at', null)
      .select('id')
    if (error) throw error

    if (!revoked || revoked.length === 0) {
      // 파트너가 먼저 폐기했다면 이미 원하는 상태다 — 처음 폐기한 시각을 지키고 성공으로 답한다.
      const { data: existing, error: readError } = await supabase
        .from('agent_tokens')
        .select('id')
        .eq('id', id)
        .eq('couple_id', scope.coupleId)
        .maybeSingle()
      if (readError) throw readError
      if (!existing) return notFound()
    }
    return NextResponse.json({ data: { id } })
  } catch (err) {
    reportError('[DELETE /api/agent-tokens/[id]]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

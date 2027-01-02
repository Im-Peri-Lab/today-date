import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { AGENT_TOKEN_TTL_DAYS, generateAgentToken, hashAgentToken } from '@/lib/agent/tokens'
import { readJsonBody, zodErrorResponse } from '@/lib/api/validation'
import { getCoupleById, getCoupleUsers } from '@/lib/auth/couple'
import { checkCouplePasscode } from '@/lib/auth/passcodeCheck'
import { requireCoupleScope } from '@/lib/auth/coupleScope'
import { getSupabaseClient } from '@/lib/supabase/client'
import { reportError } from '@/lib/observability'
import { AGENT_TOKEN_NAME_MAX, type AgentTokenSummary } from '@/lib/agent/tokenSummary'

export const dynamic = 'force-dynamic'

/*
 * AI 연결 토큰의 목록·발급. 로그인 세션 전용이다 — 일부러 /api/agent/ 밖에 두어 미들웨어가
 * 세션을 요구하고, 라우트도 세션만 본다. Authorization 헤더는 읽지 않으므로 에이전트 토큰으로는
 * 새 토큰을 만들거나 폐기할 수 없다.
 */

const createSchema = z.object({
  name: z
    .string({ error: '이름을 입력해 주세요.' })
    .trim()
    .min(1, '이름을 입력해 주세요.')
    .max(AGENT_TOKEN_NAME_MAX, `이름은 ${AGENT_TOKEN_NAME_MAX}자 이하로 입력해 주세요.`),
  passcode: z.string({ error: '패스코드를 입력해 주세요.' }).min(1, '패스코드를 입력해 주세요.'),
})

const SUMMARY_COLUMNS = 'id,name,user_id,created_at,expires_at,last_used_at'

type TokenRow = Omit<AgentTokenSummary, 'owner'> & { user_id: string }

function toSummary(row: TokenRow, users: { id: string; email: string; nickname: string | null }[]) {
  const owner = users.find((u) => u.id === row.user_id)
  const summary: AgentTokenSummary = {
    id: row.id,
    name: row.name,
    owner: owner ? owner.nickname ?? owner.email : '알 수 없음',
    created_at: row.created_at,
    expires_at: row.expires_at,
    last_used_at: row.last_used_at ?? null,
  }
  return summary
}

/** 이 커플의 토큰 전부(폐기한 것 제외, 만료된 것 포함). 원문도 해시도 돌려주지 않는다. */
export async function GET() {
  try {
    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    const { data, error } = await getSupabaseClient()
      .from('agent_tokens')
      .select(SUMMARY_COLUMNS)
      .eq('couple_id', scope.coupleId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
    if (error) throw error

    const users = await getCoupleUsers(scope.coupleId)
    return NextResponse.json({ data: (data as TokenRow[]).map((row) => toSummary(row, users)) })
  } catch (err) {
    reportError('[GET /api/agent-tokens]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

/** 발급 — 세션이 최대 12시간 옛 상태일 수 있어 패스코드를 다시 확인한다. 원문은 이 응답에만 실린다. */
export async function POST(req: NextRequest) {
  try {
    const bodyResult = await readJsonBody(req)
    if (!bodyResult.ok) return bodyResult.response
    const parsed = createSchema.safeParse(bodyResult.body)
    // details 에 입력값은 담기지 않는다(Zod 4 issue 에는 input 이 없다).
    if (!parsed.success) return zodErrorResponse(parsed.error)

    const scope = await requireCoupleScope()
    if (!scope.ok) return scope.response

    const [couple, users] = await Promise.all([
      getCoupleById(scope.coupleId),
      getCoupleUsers(scope.coupleId),
    ])
    const owner = users.find((u) => u.id === scope.userId)
    if (!couple || !owner) {
      return NextResponse.json({ error: '인증이 필요합니다.' }, { status: 401 })
    }

    const check = await checkCouplePasscode(couple, parsed.data.passcode)
    if (!check.ok) return check.response

    const raw = generateAgentToken()
    const { data, error } = await getSupabaseClient()
      .from('agent_tokens')
      .insert({
        couple_id: scope.coupleId,
        user_id: owner.id,
        name: parsed.data.name,
        token_hash: hashAgentToken(raw),
        expires_at: new Date(Date.now() + AGENT_TOKEN_TTL_DAYS * 86_400_000).toISOString(),
      })
      .select(SUMMARY_COLUMNS)
      .single()
    if (error) throw error

    return NextResponse.json(
      { data: toSummary(data as TokenRow, users), token: raw },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    reportError('[POST /api/agent-tokens]', err)
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

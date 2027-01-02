import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseClient } from '@/lib/supabase/client'
import { AGENT_TOKEN_PREFIX, hashAgentToken } from '@/lib/agent/tokens'
import { logError, reportError } from '@/lib/observability'

/** 토큰에서만 정해지는 요청 주체. 본문·쿼리의 값은 여기에 섞이지 않는다. */
export interface AgentScope {
  tokenId: string
  coupleId: string
  userId: string
}

const BEARER = new RegExp(`^bearer +(${AGENT_TOKEN_PREFIX}[A-Za-z0-9_-]{43})$`, 'i')
const NO_STORE = { 'Cache-Control': 'no-store' }

export function agentJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } })
}

/** 없음·틀림·만료·폐기를 구분하지 않는다 — 어느 쪽인지는 토큰을 훔친 쪽에만 쓸모 있는 정보다. */
function unauthorized() {
  return agentJson({ error: '토큰이 없거나 쓸 수 없는 토큰이에요.', code: 'unauthorized' }, 401, {
    'WWW-Authenticate': 'Bearer',
  })
}

async function authenticate(req: NextRequest): Promise<AgentScope | null> {
  const raw = BEARER.exec(req.headers.get('authorization') ?? '')?.[1]
  if (!raw) return null

  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('agent_tokens')
    .select('id, couple_id, user_id, expires_at, revoked_at')
    .eq('token_hash', hashAgentToken(raw))
    .maybeSingle()
  // 조회 실패를 401 로 읽으면 에이전트가 멀쩡한 토큰을 버린다 — 500 으로 알린다.
  if (error) throw new Error(`agent_tokens 조회 실패: ${error.message}`)
  if (!data || data.revoked_at || !(new Date(data.expires_at) > new Date())) return null

  const { error: touchError } = await supabase
    .from('agent_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', data.id)
  if (touchError) logError('[agent] last_used_at 갱신 실패:', touchError)

  return { tokenId: data.id, coupleId: data.couple_id, userId: data.user_id }
}

/**
 * `/api/agent/*` 라우트의 공통 껍데기 — 인증이 끝나야 handler 가 실행된다.
 * 미들웨어는 이 경로를 그냥 통과시키므로, 여기로 감싸지 않은 라우트는 누구에게나 열린다.
 */
export function withAgent<C>(
  tag: string,
  handler: (req: NextRequest, scope: AgentScope, ctx: C) => Promise<NextResponse>
) {
  return async (req: NextRequest, ctx: C): Promise<NextResponse> => {
    try {
      const scope = await authenticate(req)
      if (!scope) return unauthorized()
      return await handler(req, scope, ctx)
    } catch (err) {
      reportError(tag, err)
      return agentJson({ error: '서버 오류가 발생했습니다.', code: 'server_error' }, 500)
    }
  }
}

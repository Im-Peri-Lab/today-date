'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AgentTokenSummary } from '@/lib/agent/tokenSummary'
import { fetchJson } from './fetcher'

const KEY = ['agent-tokens'] as const

export function useAgentTokens() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await fetchJson<{ data: AgentTokenSummary[] }>('/api/agent-tokens')).data,
  })
}

/**
 * 발급. useMutation 을 쓰지 않는다 — 결과가 mutation 캐시에 남아, 창을 닫은 뒤에도 토큰 원문과
 * 패스코드가 메모리에 계속 있게 된다. 원문은 호출한 화면의 state 에만 둔다.
 */
export function useIssueAgentToken() {
  const qc = useQueryClient()
  return async (input: { name: string; passcode: string }): Promise<string> => {
    const { token } = await fetchJson<{ token: string }>('/api/agent-tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    qc.invalidateQueries({ queryKey: KEY })
    return token
  }
}

export function useRevokeAgentToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => fetchJson(`/api/agent-tokens/${id}`, { method: 'DELETE' }),
    // 파트너가 먼저 폐기했을 수도 있으니 실패해도 목록을 다시 읽는다.
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

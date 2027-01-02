'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { AgentTokenIssueDialog } from './AgentTokenIssueDialog'
import { AgentTokenRevokeDialog } from './AgentTokenRevokeDialog'
import { useAgentTokens, useRevokeAgentToken } from '@/hooks/useAgentTokens'
import type { AgentTokenSummary } from '@/lib/agent/tokenSummary'
import { formatKoreanTimestamp } from '@/lib/date'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

/** AI 연결 — 커플의 토큰 목록·발급·폐기. 두 사람 모두 서로의 토큰을 폐기할 수 있다. */
export function AgentTokenManager() {
  const { data: tokens, isLoading, isError, refetch } = useAgentTokens()
  const revoke = useRevokeAgentToken()
  const [issuing, setIssuing] = useState(false)
  const [revoking, setRevoking] = useState<AgentTokenSummary | null>(null)

  function confirmRevoke() {
    if (!revoking) return
    revoke.mutate(revoking.id, {
      onSuccess: () => toast.success('폐기했어요. 이제 이 토큰은 쓸 수 없어요'),
      onError: (err) => toast.error(err.message),
      onSettled: () => setRevoking(null),
    })
  }

  return (
    <div>
      <section className={cn(styles.card, styles.detailCard, 'px-5 py-1.5 lg:px-6')}>
        {isLoading ? (
          <div className="space-y-2 py-2" aria-busy="true">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className={cn(styles.skelBar, 'h-9 animate-pulse rounded-lg')} />
            ))}
          </div>
        ) : isError || !tokens ? (
          <div className="py-5 text-center">
            <p className={cn('mb-3', styles.bodyText)}>토큰 목록을 불러오지 못했어요.</p>
            <Button variant="outline" className="h-9" onClick={() => refetch()}>
              다시 시도
            </Button>
          </div>
        ) : tokens.length === 0 ? (
          <p className={cn('py-5 text-center', styles.bodyText)}>아직 연결한 AI가 없어요.</p>
        ) : (
          <ul>
            {tokens.map((t, i) => (
              <li key={t.id} className={cn('flex items-center gap-3 py-3', i > 0 && styles.divider)}>
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate', styles.cardTitleSm)}>{t.name}</p>
                  <p className={cn('truncate', styles.previewMetaText)}>{t.owner}</p>
                  <p className={styles.previewMetaText}>
                    마지막 사용 {t.last_used_at ? formatKoreanTimestamp(t.last_used_at) : '없음'}
                  </p>
                  <p className={styles.previewMetaText}>
                    {new Date(t.expires_at) <= new Date() ? '만료됨' : '만료'}{' '}
                    {formatKoreanTimestamp(t.expires_at)}
                  </p>
                </div>
                <button
                  type="button"
                  className={cn(styles.iconBtn, styles.iconBtnDanger, 'shrink-0')}
                  aria-label={`${t.name} 폐기`}
                  onClick={() => setRevoking(t)}
                >
                  <Trash2 className="h-[18px] w-[18px]" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Button
        type="button"
        variant="outline"
        className="mt-4 h-10 w-full gap-1.5"
        onClick={() => setIssuing(true)}
      >
        <Plus className="h-4 w-4" />
        토큰 발급
      </Button>
      <p className={cn('mt-3 text-xs', styles.sub)}>
        토큰을 받은 AI는 데이트 후보를 등록하고 영업시간·예약 같은 정보를 채울 수 있어요. 항목을 지우거나
        제목·메모·예정일을 바꾸지는 못하고, 별점과 후기는 볼 수 없어요. 토큰은 180일 뒤 만료돼요.
      </p>

      <AgentTokenIssueDialog open={issuing} onOpenChange={setIssuing} />
      <AgentTokenRevokeDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        name={revoking?.name ?? ''}
        loading={revoke.isPending}
        onConfirm={confirmRevoke}
      />
    </div>
  )
}

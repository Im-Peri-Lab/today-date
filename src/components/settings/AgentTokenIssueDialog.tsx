'use client'

import { useRef, useState } from 'react'
import { Check, Copy, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useIssueAgentToken } from '@/hooks/useAgentTokens'
import { AGENT_TOKEN_NAME_MAX } from '@/lib/agent/tokenSummary'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

interface AgentTokenIssueDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const ctaClass = cn(styles.detailPrimaryBtn, 'h-10 w-full gap-1.5 text-white hover:brightness-105')

/**
 * 토큰 발급 — 입력(이름·패스코드) → 원문 1회 표시. 원문은 이 컴포넌트의 state 에만 있고 닫으면 사라진다.
 * 입력 폼 다이얼로그라 닫기는 상단 X 하나, 하단은 CTA 하나(§11).
 */
export function AgentTokenIssueDialog({ open, onOpenChange }: AgentTokenIssueDialogProps) {
  const [saving, setSaving] = useState(false)
  const [token, setToken] = useState<string | null>(null)

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        if (saving) return
        // 원문은 다시 볼 수 없으므로 바깥을 잘못 눌러 닫히지 않게 한다.
        if (token && details?.reason === 'outside-press') return
        if (!next) setToken(null)
        onOpenChange(next)
      }}
    >
      <DialogContent>
        {open &&
          (token ? (
            <IssuedBody token={token} />
          ) : (
            <IssueForm saving={saving} setSaving={setSaving} onIssued={setToken} />
          ))}
      </DialogContent>
    </Dialog>
  )
}

function IssueForm({
  saving,
  setSaving,
  onIssued,
}: {
  saving: boolean
  setSaving: (saving: boolean) => void
  onIssued: (token: string) => void
}) {
  const issue = useIssueAgentToken()
  const [name, setName] = useState('')
  const [passcode, setPasscode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const ready = name.trim() !== '' && passcode !== ''

  async function submit() {
    if (!ready || saving) return
    setSaving(true)
    setError(null)
    try {
      onIssued(await issue({ name: name.trim(), passcode }))
    } catch (err) {
      setPasscode('')
      setError(err instanceof Error ? err.message : '요청 처리 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>토큰 발급</DialogTitle>
      </DialogHeader>

      <div className="space-y-1.5">
        <Label htmlFor="agent-token-name">이름</Label>
        <Input
          id="agent-token-name"
          type="text"
          autoComplete="off"
          maxLength={AGENT_TOKEN_NAME_MAX}
          placeholder="예: 살뜰이"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="agent-token-passcode">패스코드 확인</Label>
        <Input
          id="agent-token-passcode"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'agent-token-error' : undefined}
        />
        {error && (
          <p id="agent-token-error" role="alert" className="text-xs text-red-500">
            {error}
          </p>
        )}
      </div>

      <Button type="submit" disabled={!ready || saving} className={ctaClass}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        {saving ? '발급 중...' : '발급하기'}
      </Button>
    </form>
  )
}

function IssuedBody({ token }: { token: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
      toast.success('토큰을 복사했어요')
    } catch {
      // 권한 거부·비보안 접속 — 직접 복사할 수 있게 전체를 선택해 둔다.
      inputRef.current?.focus()
      inputRef.current?.select()
      toast.error('자동으로 복사하지 못했어요. 선택된 토큰을 직접 복사해 주세요')
    }
  }

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>토큰이 발급됐어요</DialogTitle>
        <DialogDescription>
          지금 한 번만 볼 수 있어요. 복사해서 AI 에이전트 설정에 넣고, 다른 곳에는 공유하지 마세요.
        </DialogDescription>
      </DialogHeader>
      <Input
        ref={inputRef}
        readOnly
        value={token}
        aria-label="발급된 토큰"
        onFocus={(e) => e.currentTarget.select()}
      />
      <Button type="button" onClick={copy} className={ctaClass}>
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? '복사했어요' : '복사하기'}
      </Button>
    </div>
  )
}

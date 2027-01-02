'use client'

import { Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface AgentTokenRevokeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  loading: boolean
  onConfirm: () => void
}

/** 결정 다이얼로그 — 닫기는 하단 "취소" 하나(§11). 폐기는 되돌릴 수 없고 바로 적용된다. */
export function AgentTokenRevokeDialog({
  open,
  onOpenChange,
  name,
  loading,
  onConfirm,
}: AgentTokenRevokeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent className="max-w-xs" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>토큰을 폐기할까요?</DialogTitle>
          <DialogDescription>
            <span className="font-medium break-words text-[color:var(--s-ink,#1a1033)]">{name}</span>
            {'  '}
            바로 연결이 끊기고 되돌릴 수 없어요. 이미 등록한 항목은 그대로 남아요.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="h-9" disabled={loading} />}>
            취소
          </DialogClose>
          <Button variant="destructive" className="h-9" onClick={onConfirm} disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? '폐기 중...' : '폐기'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

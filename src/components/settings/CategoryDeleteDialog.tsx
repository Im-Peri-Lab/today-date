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

interface CategoryDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  /** 이 카테고리에 연결된 항목 수 — 0 보다 크면 미분류로 옮겨진다고 알린다 */
  itemCount: number
  loading: boolean
  onConfirm: () => void
}

/** 결정 다이얼로그 — 닫기는 하단 "취소" 하나(§11). 항목은 지워지지 않고 미분류로 옮겨진다. */
export function CategoryDeleteDialog({
  open,
  onOpenChange,
  name,
  itemCount,
  loading,
  onConfirm,
}: CategoryDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent className="max-w-xs" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>카테고리를 삭제할까요?</DialogTitle>
          <DialogDescription>
            <span className="font-medium text-[color:var(--s-ink,#1a1033)]">{name}</span>
            {'  '}
            {itemCount > 0
              ? `${itemCount}건은 미분류로 옮겨집니다.`
              : '연결된 항목이 없어요.'}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="h-9" disabled={loading} />}>
            취소
          </DialogClose>
          <Button variant="destructive" className="h-9" onClick={onConfirm} disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? '삭제 중...' : '삭제'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

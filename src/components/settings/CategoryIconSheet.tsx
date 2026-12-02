'use client'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CategoryIconGrid } from './CategoryIconGrid'
import { cn } from '@/lib/utils'

interface CategoryIconSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 어느 카테고리의 아이콘인지 설명 줄에 표시 */
  name: string
  currentKey: string
  saving: boolean
  onSelect: (key: string) => void
}

/**
 * 줄의 아이콘을 눌렀을 때 뜨는 아이콘 선택 시트. 고르면 즉시 저장한다(확인 버튼 없음, 상단 X 만 — §11).
 * 모바일은 하단 고정 시트, sm 이상은 중앙 다이얼로그(카테고리 변경 시트와 같은 배치).
 */
export function CategoryIconSheet({ open, onOpenChange, name, currentKey, saving, onSelect }: CategoryIconSheetProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className={cn(
          'top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 rounded-b-none pb-6',
          'data-open:slide-in-from-bottom-8 data-closed:slide-out-to-bottom-8',
          'sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-sm sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-b-xl sm:pb-4'
        )}
      >
        <DialogHeader>
          <DialogTitle>아이콘 선택</DialogTitle>
          <DialogDescription className="line-clamp-1 pr-8">{name}</DialogDescription>
        </DialogHeader>
        <CategoryIconGrid value={currentKey} onSelect={onSelect} disabled={saving} />
      </DialogContent>
    </Dialog>
  )
}

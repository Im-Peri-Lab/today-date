'use client'

import { Check, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useCategories } from '@/hooks/useCategories'
import { CategoryIcon } from './categoryIcon'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

interface CategoryChangeSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  track: 'activity' | 'place'
  /** 항목 제목 — 어느 항목을 옮기는지 설명 줄에 표시 */
  title: string
  currentCategoryId: string | null
  /** 저장 중인 카테고리 id — 그 행의 체크 자리에 스피너, 나머지 행은 잠금 */
  pendingId: string | null
  onSelect: (category: { id: string; name: string }) => void
}

/**
 * 카드 ⋮ 메뉴 "카테고리 변경" 바텀시트. 행을 누르면 즉시 저장(확인 버튼 없음) — 입력 다이얼로그지만
 * 선택 자체가 주행동이라 CTA 없이 상단 X 만 둔다(§11). 모바일은 하단 고정 시트, sm 이상은 기존 다이얼로그 위치.
 * 목록은 정보 수정 폼(CategorySelect)과 같은 카테고리 API·이름→lucide 아이콘 매핑을 쓴다.
 */
export function CategoryChangeSheet({
  open,
  onOpenChange,
  track,
  title,
  currentCategoryId,
  pendingId,
  onSelect,
}: CategoryChangeSheetProps) {
  const { data: categories, isLoading } = useCategories(track)
  const saving = pendingId !== null

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent
        className={cn(
          // 모바일: 화면 하단에 붙는 시트(위 모서리만 둥글게, 아래에서 올라옴)
          'top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 rounded-b-none pb-6',
          'data-open:slide-in-from-bottom-8 data-closed:slide-out-to-bottom-8',
          // sm 이상: 기존 다이얼로그와 같은 중앙 배치
          'sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-sm sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-b-xl sm:pb-4'
        )}
      >
        <DialogHeader>
          <DialogTitle>카테고리 변경</DialogTitle>
          <DialogDescription className="line-clamp-1 pr-8">{title}</DialogDescription>
        </DialogHeader>

        {isLoading || !categories ? (
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={cn(styles.skelBar, 'h-10 animate-pulse rounded-[0.625rem]')} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="카테고리">
            {categories.map((cat) => {
              const active = cat.id === currentCategoryId
              const pending = cat.id === pendingId
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={saving}
                  onClick={() => (active ? onOpenChange(false) : onSelect({ id: cat.id, name: cat.name }))}
                  className={cn(
                    styles.option,
                    active && styles.optionActive,
                    'disabled:cursor-not-allowed',
                    saving && !pending && 'opacity-50'
                  )}
                >
                  <span className="flex w-full min-w-0 items-center gap-2">
                    <CategoryIcon name={cat.name} iconKey={cat.icon_key} className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-left">{cat.name}</span>
                    {pending ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    ) : active ? (
                      <Check className="h-4 w-4 shrink-0" />
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

'use client'

import { CategoryIcon } from '@/components/track/categoryIcon'
import { CATEGORY_ICON_KEYS } from '@/lib/categoryIconKeys'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

interface CategoryIconGridProps {
  value: string
  onSelect: (key: string) => void
  disabled?: boolean
}

/** 정해 둔 lucide 아이콘 세트에서 하나를 고르는 그리드(색상 선택 없음). 추가 다이얼로그·아이콘 시트가 함께 쓴다. */
export function CategoryIconGrid({ value, onSelect, disabled }: CategoryIconGridProps) {
  return (
    <div role="radiogroup" aria-label="아이콘" className="flex flex-wrap gap-1.5">
      {CATEGORY_ICON_KEYS.map((key) => {
        const active = key === value
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={key}
            title={key}
            disabled={disabled}
            onClick={() => onSelect(key)}
            className={cn(
              styles.chip,
              active && styles.chipActive,
              'w-9 justify-center px-0 disabled:cursor-not-allowed disabled:opacity-50'
            )}
          >
            <CategoryIcon name="" iconKey={key} className="h-4 w-4" />
          </button>
        )
      })}
    </div>
  )
}

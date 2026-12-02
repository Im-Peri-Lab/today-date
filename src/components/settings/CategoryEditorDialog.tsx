'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CategoryIcon } from '@/components/track/categoryIcon'
import {
  CATEGORY_ICON_KEYS,
  CATEGORY_NAME_MAX,
  DEFAULT_CATEGORY_ICON_KEY,
} from '@/lib/categoryIconKeys'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

export interface CategoryEditorValue {
  name: string
  icon_key: string
}

interface CategoryEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 수정이면 현재 값, 추가면 null */
  initial: (CategoryEditorValue & { id: string }) | null
  saving: boolean
  /** 서버가 돌려준 오류(이름 중복 등) — 입력 아래에 보인다 */
  error: string | null
  onSave: (value: CategoryEditorValue) => void
}

/**
 * 카테고리 추가·수정 다이얼로그. 입력 폼 다이얼로그라 닫기는 상단 X 하나, 하단은 저장 CTA 하나(§11).
 * 아이콘은 정해 둔 lucide 세트에서만 고른다(색상 선택은 없다).
 */
export function CategoryEditorDialog(props: CategoryEditorDialogProps) {
  // 열릴 때마다 새 상태로 시작하도록 열림 여부·대상을 key 로 묶는다.
  const key = props.open ? `open-${props.initial?.id ?? 'new'}` : 'closed'
  return (
    <Dialog open={props.open} onOpenChange={(next) => !props.saving && props.onOpenChange(next)}>
      <DialogContent>{props.open && <EditorBody key={key} {...props} />}</DialogContent>
    </Dialog>
  )
}

function EditorBody({ initial, saving, error, onSave }: CategoryEditorDialogProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [iconKey, setIconKey] = useState(initial?.icon_key ?? DEFAULT_CATEGORY_ICON_KEY)
  const trimmed = name.trim()
  const unchanged = initial !== null && trimmed === initial.name && iconKey === initial.icon_key
  const invalid = trimmed.length === 0

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (invalid || unchanged || saving) return
        onSave({ name: trimmed, icon_key: iconKey })
      }}
    >
      <DialogHeader>
        <DialogTitle>{initial ? '카테고리 수정' : '카테고리 추가'}</DialogTitle>
      </DialogHeader>

      <div className="space-y-1.5">
        <Label htmlFor="category-name">이름</Label>
        <Input
          id="category-name"
          type="text"
          autoComplete="off"
          maxLength={CATEGORY_NAME_MAX}
          placeholder="예: 드라이브"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          autoFocus
        />
        {error && (
          <p role="alert" className="text-xs text-red-500">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>아이콘</Label>
        <div role="radiogroup" aria-label="아이콘" className="flex flex-wrap gap-1.5">
          {CATEGORY_ICON_KEYS.map((key) => {
            const active = key === iconKey
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={key}
                title={key}
                onClick={() => setIconKey(key)}
                className={cn(
                  styles.chip,
                  active && styles.chipActive,
                  'w-9 justify-center px-0'
                )}
              >
                <CategoryIcon name="" iconKey={key} className="h-4 w-4" />
              </button>
            )
          })}
        </div>
      </div>

      <Button
        type="submit"
        disabled={invalid || unchanged || saving}
        className={cn(styles.detailPrimaryBtn, 'h-10 w-full gap-1.5 text-white hover:brightness-105')}
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        {saving ? '저장 중...' : '저장하기'}
      </Button>
    </form>
  )
}

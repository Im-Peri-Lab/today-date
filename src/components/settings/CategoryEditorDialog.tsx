'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CategoryIconGrid } from './CategoryIconGrid'
import { CATEGORY_NAME_MAX, DEFAULT_CATEGORY_ICON_KEY } from '@/lib/categoryIconKeys'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

export interface CategoryEditorValue {
  name: string
  icon_key: string
}

interface CategoryEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  saving: boolean
  /** 서버가 돌려준 오류(이름 중복 등) — 입력 아래에 보인다 */
  error: string | null
  onSave: (value: CategoryEditorValue) => void
}

/**
 * 카테고리 추가 다이얼로그. 입력 폼 다이얼로그라 닫기는 상단 X 하나, 하단은 저장 CTA 하나(§11).
 * (이름·아이콘 수정은 줄에서 바로 한다 — CategoryRow.)
 */
export function CategoryEditorDialog(props: CategoryEditorDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={(next) => !props.saving && props.onOpenChange(next)}>
      {/* 열릴 때마다 입력 상태를 새로 시작하도록 열린 동안에만 마운트한다. */}
      <DialogContent>{props.open && <EditorBody {...props} />}</DialogContent>
    </Dialog>
  )
}

function EditorBody({ saving, error, onSave }: CategoryEditorDialogProps) {
  const [name, setName] = useState('')
  const [iconKey, setIconKey] = useState<string>(DEFAULT_CATEGORY_ICON_KEY)
  const trimmed = name.trim()

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!trimmed || saving) return
        onSave({ name: trimmed, icon_key: iconKey })
      }}
    >
      <DialogHeader>
        <DialogTitle>카테고리 추가</DialogTitle>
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
        <CategoryIconGrid value={iconKey} onSelect={setIconKey} />
      </div>

      <Button
        type="submit"
        disabled={!trimmed || saving}
        className={cn(styles.detailPrimaryBtn, 'h-10 w-full gap-1.5 text-white hover:brightness-105')}
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        {saving ? '저장 중...' : '저장하기'}
      </Button>
    </form>
  )
}

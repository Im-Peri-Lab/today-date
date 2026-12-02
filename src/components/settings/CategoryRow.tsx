'use client'

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Eye, EyeOff, GripVertical, Lock, Trash2 } from 'lucide-react'
import { CategoryIcon } from '@/components/track/categoryIcon'
import type { ManagedCategory } from '@/hooks/useCategories'
import { CATEGORY_NAME_MAX } from '@/lib/categoryIconKeys'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

export interface HandleProps {
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void
  onPointerMove: (e: PointerEvent<HTMLButtonElement>) => void
  onPointerUp: (e: PointerEvent<HTMLButtonElement>) => void
  onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => void
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void
}

interface CategoryRowProps {
  category: ManagedCategory
  /** 같은 커플의 다른 카테고리 이름 — 이름 변경 중복 검사용 */
  otherNames: string[]
  /** 끌리는 줄이면 true(떠 있는 모양), style 은 이동 변환 */
  dragging: boolean
  /** 놓은 뒤 새 자리로 내려앉는 중(다른 줄 위에 그려지고, 그림자가 사라진다) */
  landing?: boolean
  /** 다른 줄이 내려앉기를 시작하는 프레임 — transform 이 풀려도 애니메이션하지 않는다 */
  still?: boolean
  style?: CSSProperties
  handleProps: HandleProps
  showDivider: boolean
  onOpenIcon: () => void
  /** 서버에 이름을 저장한다. 성공하면 null, 실패하면 보여 줄 오류 문구 */
  onRename: (name: string) => Promise<string | null>
  onToggleHidden: () => void
  onDelete: () => void
}

const isSystem = (c: ManagedCategory) => c.system_key != null

/**
 * 카테고리 관리의 한 줄 — 손잡이(⋮⋮) · 아이콘 · 이름+건수 · 숨김 토글 · 삭제. 모든 편집이 줄에서 바로 일어난다.
 * 미분류(system_key)는 손잡이·숨김·삭제·이름 편집 없이 이름·건수·잠금 표시만 있다.
 * 버튼은 전부 .iconBtn(36px) 유틸 아이콘 버튼 기준(§7) — 터치 영역을 따로 만들지 않는다.
 */
export function CategoryRow({
  category: c,
  otherNames,
  dragging,
  landing = false,
  still = false,
  style,
  handleProps,
  showDivider,
  onOpenIcon,
  onRename,
  onToggleHidden,
  onDelete,
}: CategoryRowProps) {
  const system = isSystem(c)

  return (
    <li
      data-category-id={c.id}
      style={style}
      className={cn(
        styles.catRow,
        dragging && styles.catRowDragging,
        landing && styles.catRowLanding,
        still && styles.catRowStill,
        'flex items-start gap-0.5 py-0.5',
        showDivider && styles.divider
      )}
    >
      {/* 손잡이 — 이 버튼 위에서만 끌린다(touch-action:none). 미분류는 같은 폭의 빈칸으로 정렬만 맞춘다. */}
      {system ? (
        <span className="-ml-[9px] h-9 w-9 shrink-0" aria-hidden />
      ) : (
        <button
          type="button"
          className={cn(styles.iconBtn, styles.dragHandle, 'shrink-0', '-ml-[9px]')}
          aria-label={`${c.name} 순서 변경 (끌어서 옮기거나 위아래 방향키)`}
          onContextMenu={(e) => e.preventDefault()}
          {...handleProps}
        >
          <GripVertical className="h-[18px] w-[18px]" />
        </button>
      )}

      {system ? (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center" aria-hidden>
          <CategoryIcon name={c.name} iconKey={c.icon_key} className="h-[18px] w-[18px]" />
        </span>
      ) : (
        <button
          type="button"
          className={cn(styles.iconBtn, styles.iconBtnKeepStroke, 'shrink-0', c.is_hidden && 'opacity-40')}
          aria-label={`${c.name} 아이콘 변경`}
          onClick={onOpenIcon}
        >
          <CategoryIcon name={c.name} iconKey={c.icon_key} className="h-[18px] w-[18px]" />
        </button>
      )}

      <div className="min-w-0 flex-1">
        {system ? (
          <div className="flex h-9 min-w-0 items-center gap-1.5">
            <span className={cn('truncate', styles.bodyText)}>{c.name}</span>
            <span className={cn('shrink-0', styles.captionText)}>{c.item_count}건</span>
          </div>
        ) : (
          <NameCell category={c} otherNames={otherNames} onRename={onRename} />
        )}
      </div>

      {system ? (
        <span className="flex h-9 w-[4.5rem] shrink-0 items-center justify-center" title="이름·숨김·삭제를 할 수 없는 기본 카테고리예요">
          <Lock className={cn('h-4 w-4', styles.faint)} aria-label="수정할 수 없는 기본 카테고리" />
        </span>
      ) : (
        <>
          <button
            type="button"
            className={cn(styles.iconBtn, 'shrink-0')}
            aria-label={c.is_hidden ? `${c.name} 숨김 해제` : `${c.name} 숨기기`}
            aria-pressed={c.is_hidden}
            onClick={onToggleHidden}
          >
            {c.is_hidden ? (
              <EyeOff className="h-[18px] w-[18px]" style={{ color: 'var(--s-faint, #9ca3af)' }} />
            ) : (
              <Eye className="h-[18px] w-[18px]" />
            )}
          </button>
          <button
            type="button"
            className={cn(styles.iconBtn, styles.iconBtnDanger, 'shrink-0')}
            aria-label={`${c.name} 삭제`}
            onClick={onDelete}
          >
            <Trash2 className="h-[18px] w-[18px]" />
          </button>
        </>
      )}
    </li>
  )
}

/**
 * 이름 칸 — 평소엔 이름+건수 한 줄 버튼, 누르면 그 자리에서 입력으로 바뀐다.
 * Enter·바깥 탭(blur)=저장, Esc=원복. 빈 이름·중복은 그 자리에 오류를 보이고 편집을 유지한다.
 */
function NameCell({
  category: c,
  otherNames,
  onRename,
}: {
  category: ManagedCategory
  otherNames: string[]
  onRename: (name: string) => Promise<string | null>
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(c.name)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // Esc 로 취소한 직후 이어지는 blur 가 저장으로 번지지 않게, 저장 중 blur 가 중복 저장하지 않게 막는다.
  const skipBlurRef = useRef(false)
  const busyRef = useRef(false)

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  function start() {
    skipBlurRef.current = false
    setValue(c.name)
    setError(null)
    setEditing(true)
  }

  function cancel() {
    skipBlurRef.current = true
    setEditing(false)
    setError(null)
    setValue(c.name)
  }

  async function commit() {
    if (busyRef.current || skipBlurRef.current) return
    const name = value.trim()
    if (name === c.name) {
      setEditing(false)
      setError(null)
      return
    }
    if (!name) return setError('이름을 입력해 주세요.')
    if (otherNames.includes(name)) return setError('이미 있는 이름이에요.')

    busyRef.current = true
    setSaving(true)
    const message = await onRename(name)
    busyRef.current = false
    setSaving(false)
    if (message) return setError(message) // 편집 유지
    setEditing(false)
    setError(null)
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={start}
        aria-label={`${c.name} 이름 수정`}
        className={cn('flex h-9 w-full min-w-0 items-center gap-1.5 text-left', c.is_hidden && 'opacity-40')}
      >
        <span className={cn('truncate', styles.bodyText)}>{c.name}</span>
        <span className={cn('shrink-0', styles.captionText)}>{c.item_count}건</span>
      </button>
    )
  }

  return (
    <div>
      <div className="flex h-9 items-center">
        <input
          ref={inputRef}
          type="text"
          autoComplete="off"
          maxLength={CATEGORY_NAME_MAX}
          value={value}
          disabled={saving}
          aria-label={`${c.name} 이름`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `cat-err-${c.id}` : undefined}
          onChange={(e) => {
            setValue(e.target.value)
            if (error) setError(null)
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void commit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              cancel()
            }
          }}
          autoFocus
          className={styles.catNameInput}
        />
      </div>
      {error && (
        <p id={`cat-err-${c.id}`} role="alert" className="mt-1 text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  )
}

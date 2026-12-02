'use client'

import { useEffect, useMemo, useState, type PointerEvent } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CategoryEditorDialog, type CategoryEditorValue } from './CategoryEditorDialog'
import { CategoryDeleteDialog } from './CategoryDeleteDialog'
import { CategoryIconSheet } from './CategoryIconSheet'
import { CategoryRow, type HandleProps } from './CategoryRow'
import {
  useCreateCategory,
  useDeleteCategory,
  useManagedCategories,
  useReorderCategories,
  useUpdateCategory,
  type CategoryTrack,
  type ManagedCategory,
} from '@/hooks/useCategories'
import { clampDragOffset, dragTargetIndex, moveId, rowShift } from '@/lib/categoryReorder'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

const TRACKS: { value: CategoryTrack; label: string }[] = [
  { value: 'activity', label: '액티비티' },
  { value: 'place', label: '다이닝' },
]

const isSystem = (c: ManagedCategory) => c.system_key != null

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : '요청 처리 중 오류가 발생했습니다.'
}

interface DragState {
  id: string
  from: number
  startY: number
  /** 끌린 거리 — 목록 범위 안으로 이미 제한된 값 */
  dy: number
  rowHeight: number
}

/**
 * 놓은 직후 "내려앉기" 상태. 순서가 바뀌면 DOM 위치(layout)가 즉시 옮겨 가므로, 끌던 줄은 손을 놓은 자리에서
 * 보이도록 잔여 거리(y)만큼 transform 을 유지한 채(hold, 애니메이션 없음) 한 프레임 그린 뒤 transform 을
 * 풀어(land, 150ms) 새 자리로 앉힌다. hold 동안 다른 줄은 transform 이 풀려도 애니메이션하지 않는다.
 */
interface SettleState {
  id: string
  /** 새 layout 위치에서 손을 놓은 시각 위치까지의 거리(px) */
  y: number
  phase: 'hold' | 'land'
}

/**
 * 카테고리 관리 — 탭별(액티비티/다이닝)로 줄에서 바로 편집한다.
 *  · 순서: 왼쪽 손잡이(≡)를 끌어 옮기고, 놓는 순간 저장(실패하면 원래 순서로 되돌림). 방향키로도 옮길 수 있다.
 *  · 아이콘: 아이콘 버튼 → 선택 시트 / 이름: 이름을 눌러 그 자리에서 입력
 *  · 숨김: 눈 토글 / 삭제: 휴지통(건수와 무관하게 확인창)
 * 미분류(system_key)는 편집 컨트롤 없이 맨 아래 고정이다(API 도 막는다).
 */
export function CategoryManager() {
  const [track, setTrack] = useState<CategoryTrack>('activity')
  const { data: categories, isLoading, isError, refetch } = useManagedCategories(track)
  const create = useCreateCategory(track)
  const update = useUpdateCategory(track)
  const remove = useDeleteCategory(track)
  const reorder = useReorderCategories(track)

  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [iconTarget, setIconTarget] = useState<ManagedCategory | null>(null)
  const [deleting, setDeleting] = useState<ManagedCategory | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [settle, setSettle] = useState<SettleState | null>(null)
  // 놓은 직후 저장 응답을 기다리는 동안 보여 줄 새 순서(캐시가 갱신되기 전 한 프레임 깜빡임 방지)
  const [localOrder, setLocalOrder] = useState<string[] | null>(null)

  const all = useMemo(() => categories ?? [], [categories])
  const system = all.filter(isSystem)
  const movable = useMemo(() => {
    const base = all.filter((c) => !isSystem(c))
    if (!localOrder) return base
    const byId = new Map(base.map((c) => [c.id, c]))
    const ordered = localOrder.map((id) => byId.get(id)).filter((c): c is ManagedCategory => !!c)
    return ordered.length === base.length ? ordered : base
  }, [all, localOrder])
  const ids = movable.map((c) => c.id)

  // hold(1프레임) → land(150ms) → 끝. 두 번의 rAF 로 hold 스타일이 실제로 그려진 뒤 transform 을 푼다.
  useEffect(() => {
    if (!settle) return
    if (settle.phase === 'hold') {
      let raf2 = 0
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setSettle((s) => (s ? { ...s, phase: 'land' } : s)))
      })
      return () => {
        cancelAnimationFrame(raf1)
        cancelAnimationFrame(raf2)
      }
    }
    const t = setTimeout(() => setSettle(null), 200)
    return () => clearTimeout(t)
  }, [settle])

  // ── 순서 저장 ──
  function commitOrder(next: string[]) {
    setLocalOrder(next)
    reorder.mutate(next, {
      onError: (err) => toast.error(errorMessage(err)), // 캐시는 훅이 원래 순서로 되돌린다
      onSettled: () => setLocalOrder(null),
    })
  }

  function handlePropsFor(c: ManagedCategory, index: number): HandleProps {
    return {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        if (reorder.isPending || drag || settle) return
        const row = e.currentTarget.closest('li')
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag({ id: c.id, from: index, startY: e.clientY, dy: 0, rowHeight: row?.offsetHeight ?? 40 })
      },
      onPointerMove: (e) => {
        setDrag((d) =>
          d && d.id === c.id
            ? { ...d, dy: clampDragOffset(d.from, e.clientY - d.startY, d.rowHeight, ids.length) }
            : d
        )
      },
      onPointerUp: (e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
        if (!drag || drag.id !== c.id) return
        const target = dragTargetIndex(drag.from, drag.dy, drag.rowHeight, ids.length)
        const next = moveId(ids, drag.from, target)
        // 새 layout 에서의 위치(= 목표 칸) 기준으로 손을 놓은 자리까지의 거리. 순서가 안 바뀌면 target===from 이라 dy 그대로.
        setSettle({ id: c.id, y: drag.dy - (target - drag.from) * drag.rowHeight, phase: 'hold' })
        setDrag(null)
        if (next !== ids) commitOrder(next)
      },
      onPointerCancel: () => setDrag(null),
      onKeyDown: (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        if (reorder.isPending) return
        const next = moveId(ids, index, index + (e.key === 'ArrowUp' ? -1 : 1))
        if (next !== ids) commitOrder(next)
      },
    }
  }

  // ── 줄 편집 ──
  async function rename(c: ManagedCategory, name: string): Promise<string | null> {
    try {
      await update.mutateAsync({ id: c.id, patch: { name } })
      toast.success('수정되었습니다!')
      return null
    } catch (err) {
      return errorMessage(err)
    }
  }

  function toggleHidden(c: ManagedCategory) {
    update.mutate(
      { id: c.id, patch: { is_hidden: !c.is_hidden } },
      {
        onSuccess: () => toast.success(c.is_hidden ? '숨김을 해제했어요' : '숨겼어요'),
        onError: (err) => toast.error(errorMessage(err)),
      }
    )
  }

  function chooseIcon(key: string) {
    if (!iconTarget) return
    if (key === (iconTarget.icon_key ?? 'Tag')) return setIconTarget(null)
    update.mutate(
      { id: iconTarget.id, patch: { icon_key: key } },
      {
        onSuccess: () => {
          setIconTarget(null)
          toast.success('수정되었습니다!')
        },
        onError: (err) => toast.error(errorMessage(err)),
      }
    )
  }

  function confirmDelete() {
    if (!deleting) return
    remove.mutate(deleting.id, {
      onSuccess: ({ moved }) => {
        setDeleting(null)
        toast.success(moved > 0 ? `삭제했어요. ${moved}건은 미분류로 옮겼어요` : '삭제했어요')
      },
      onError: (err) => {
        setDeleting(null)
        toast.error(errorMessage(err))
      },
    })
  }

  function add(value: CategoryEditorValue) {
    setAddError(null)
    create.mutate(value, {
      onSuccess: () => {
        setAdding(false)
        toast.success('카테고리를 추가했어요')
      },
      onError: (err) => setAddError(errorMessage(err)),
    })
  }

  // 끌리는 동안 줄마다 이동 거리를 계산한다(끌린 줄은 손가락을 따라가고, 나머지는 비켜 선다).
  const target = drag ? dragTargetIndex(drag.from, drag.dy, drag.rowHeight, ids.length) : -1
  function rowStyle(index: number, id: string) {
    if (settle) {
      const y = settle.id === id && settle.phase === 'hold' ? settle.y : 0
      return y ? { transform: `translateY(${y}px)` } : undefined
    }
    if (!drag) return undefined
    const y = drag.id === id ? drag.dy : rowShift(index, drag.from, target, drag.rowHeight)
    return y ? { transform: `translateY(${y}px)` } : undefined
  }

  return (
    <div>
      <div className={styles.segment} role="tablist" aria-label="카테고리 종류">
        {TRACKS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={track === t.value}
            onClick={() => setTrack(t.value)}
            className={cn(styles.segmentBtn, 'flex-1', track === t.value && styles.segmentBtnActive)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section className={cn(styles.card, styles.detailCard, 'mt-4 px-3 py-1.5 lg:px-4')}>
        {isLoading ? (
          <div className="space-y-2 py-2" aria-busy="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className={cn(styles.skelBar, 'h-9 animate-pulse rounded-lg')} />
            ))}
          </div>
        ) : isError || !categories ? (
          <div className="py-5 text-center">
            <p className={cn('mb-3', styles.bodyText)}>카테고리를 불러오지 못했어요.</p>
            <Button variant="outline" className="h-9" onClick={() => refetch()}>
              다시 시도
            </Button>
          </div>
        ) : (
          <ul>
            {movable.map((c, index) => (
              <CategoryRow
                key={c.id}
                category={c}
                otherNames={all.filter((o) => o.id !== c.id).map((o) => o.name)}
                dragging={drag?.id === c.id || (settle?.phase === 'hold' && settle.id === c.id)}
                landing={settle?.phase === 'land' && settle.id === c.id}
                still={settle?.phase === 'hold' && settle.id !== c.id}
                style={rowStyle(index, c.id)}
                handleProps={handlePropsFor(c, index)}
                showDivider={index > 0}
                onOpenIcon={() => setIconTarget(c)}
                onRename={(name) => rename(c, name)}
                onToggleHidden={() => toggleHidden(c)}
                onDelete={() => setDeleting(c)}
              />
            ))}
            {system.map((c, i) => (
              <CategoryRow
                key={c.id}
                category={c}
                otherNames={[]}
                dragging={false}
                handleProps={NO_HANDLE}
                showDivider={movable.length + i > 0}
                onOpenIcon={noop}
                onRename={async () => null}
                onToggleHidden={noop}
                onDelete={noop}
              />
            ))}
          </ul>
        )}
      </section>

      <Button
        type="button"
        variant="outline"
        className="mt-4 h-10 w-full gap-1.5"
        onClick={() => {
          setAddError(null)
          setAdding(true)
        }}
        disabled={isLoading || isError}
      >
        <Plus className="h-4 w-4" />
        카테고리 추가
      </Button>
      <p className={cn('mt-3 text-xs', styles.sub)}>
        왼쪽 ≡ 를 끌어 순서를 바꾸고, 아이콘·이름을 눌러 바로 고쳐요. 숨긴 카테고리는 필터·등록 폼·추천에서 빠지고
        이미 붙은 항목의 뱃지는 그대로 보여요. 삭제하면 연결된 항목은 미분류로 옮겨져요.
      </p>

      <CategoryEditorDialog
        open={adding}
        onOpenChange={setAdding}
        saving={create.isPending}
        error={addError}
        onSave={add}
      />
      <CategoryIconSheet
        open={iconTarget !== null}
        onOpenChange={(open) => !open && setIconTarget(null)}
        name={iconTarget?.name ?? ''}
        currentKey={iconTarget?.icon_key ?? 'Tag'}
        saving={update.isPending}
        onSelect={chooseIcon}
      />
      <CategoryDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        name={deleting?.name ?? ''}
        itemCount={deleting?.item_count ?? 0}
        loading={remove.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

const noop = () => {}
const NO_HANDLE: HandleProps = {
  onPointerDown: noop,
  onPointerMove: noop,
  onPointerUp: noop,
  onPointerCancel: noop,
  onKeyDown: noop,
}

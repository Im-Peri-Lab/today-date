'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, Eye, EyeOff, Lock, MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CategoryIcon } from '@/components/track/categoryIcon'
import { CategoryEditorDialog, type CategoryEditorValue } from './CategoryEditorDialog'
import { CategoryDeleteDialog } from './CategoryDeleteDialog'
import {
  useCreateCategory,
  useDeleteCategory,
  useManagedCategories,
  useReorderCategories,
  useUpdateCategory,
  type CategoryTrack,
  type ManagedCategory,
} from '@/hooks/useCategories'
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

/**
 * 카테고리 관리 — 탭별(액티비티/다이닝)로 추가·이름·아이콘·순서·숨김·삭제.
 * 미분류(system_key)는 항목이 옮겨 가는 자리라 이름·숨김·삭제·이동 컨트롤을 두지 않는다(API 도 막는다).
 */
export function CategoryManager() {
  const [track, setTrack] = useState<CategoryTrack>('activity')
  const { data: categories, isLoading, isError, refetch } = useManagedCategories(track)
  const create = useCreateCategory(track)
  const update = useUpdateCategory(track)
  const remove = useDeleteCategory(track)
  const reorder = useReorderCategories(track)

  // null = 닫힘, 'new' = 추가, 그 외 = 수정할 카테고리
  const [editing, setEditing] = useState<ManagedCategory | 'new' | null>(null)
  const [editorError, setEditorError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<ManagedCategory | null>(null)

  const movable = (categories ?? []).filter((c) => !isSystem(c))

  function move(id: string, delta: -1 | 1) {
    const ids = movable.map((c) => c.id)
    const from = ids.indexOf(id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    reorder.mutate(ids, { onError: (err) => toast.error(errorMessage(err)) })
  }

  function save(value: CategoryEditorValue) {
    setEditorError(null)
    const done = (message: string) => {
      setEditing(null)
      toast.success(message)
    }
    if (editing === 'new') {
      create.mutate(value, {
        onSuccess: () => done('카테고리를 추가했어요'),
        onError: (err) => setEditorError(errorMessage(err)),
      })
    } else if (editing) {
      // 바뀐 필드만 보낸다.
      const patch: { name?: string; icon_key?: string } = {}
      if (value.name !== editing.name) patch.name = value.name
      if (value.icon_key !== editing.icon_key) patch.icon_key = value.icon_key
      update.mutate(
        { id: editing.id, patch },
        {
          onSuccess: () => done('수정되었습니다!'),
          onError: (err) => setEditorError(errorMessage(err)),
        }
      )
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

  function confirmDelete() {
    if (!deleting) return
    const target = deleting
    remove.mutate(target.id, {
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

      <section className={cn(styles.card, styles.detailCard, 'mt-4 px-5 py-2 lg:px-6')}>
        {isLoading ? (
          <div className="space-y-3 py-3" aria-busy="true">
            {Array.from({ length: 5 }).map((_, i) => (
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
            {categories.map((c, index) => {
              const system = isSystem(c)
              const movableIndex = movable.findIndex((m) => m.id === c.id)
              return (
                <li
                  key={c.id}
                  className={cn('flex items-center gap-2 py-2.5', index > 0 && styles.divider)}
                >
                  <CategoryIcon
                    name={c.name}
                    iconKey={c.icon_key}
                    className={cn('h-4 w-4 shrink-0', c.is_hidden && 'opacity-50')}
                  />
                  <div className={cn('min-w-0 flex-1', c.is_hidden && 'opacity-60')}>
                    <span className={cn('block truncate', styles.bodyText)}>{c.name}</span>
                    <span className={styles.captionText}>
                      {system ? '기본 카테고리 · ' : ''}
                      {c.item_count}건
                    </span>
                  </div>
                  {c.is_hidden && (
                    <span className={cn(styles.visitedTag, styles.visitedTagVisited)}>숨김</span>
                  )}
                  {system ? (
                    <Lock className={cn('mr-2 h-4 w-4 shrink-0', styles.faint)} aria-label="수정할 수 없는 카테고리" />
                  ) : (
                    <>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          className={cn(styles.mapActionBtn, 'disabled:pointer-events-none disabled:opacity-30')}
                          onClick={() => move(c.id, -1)}
                          disabled={movableIndex <= 0 || reorder.isPending}
                          aria-label={`${c.name} 위로`}
                        >
                          <ChevronUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className={cn(styles.mapActionBtn, 'disabled:pointer-events-none disabled:opacity-30')}
                          onClick={() => move(c.id, 1)}
                          disabled={movableIndex === movable.length - 1 || reorder.isPending}
                          aria-label={`${c.name} 아래로`}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <button type="button" className={styles.iconBtn} aria-label={`${c.name} 더보기`} />
                          }
                        >
                          <MoreVertical className="h-5 w-5" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem
                            onClick={() => {
                              setEditorError(null)
                              setEditing(c)
                            }}
                          >
                            <Pencil />
                            이름·아이콘 수정
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => toggleHidden(c)}>
                            {c.is_hidden ? <Eye /> : <EyeOff />}
                            {c.is_hidden ? '숨김 해제' : '숨기기'}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(c)}>
                            <Trash2 />
                            삭제
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <Button
        type="button"
        variant="outline"
        className="mt-4 h-10 w-full gap-1.5"
        onClick={() => {
          setEditorError(null)
          setEditing('new')
        }}
        disabled={isLoading || isError}
      >
        <Plus className="h-4 w-4" />
        카테고리 추가
      </Button>
      <p className={cn('mt-3 text-xs', styles.sub)}>
        숨긴 카테고리는 필터·등록 폼·추천에서 빠지고, 이미 붙은 항목의 뱃지는 그대로 보여요. 삭제하면
        연결된 항목은 미분류로 옮겨져요.
      </p>

      <CategoryEditorDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        initial={
          editing && editing !== 'new'
            ? { id: editing.id, name: editing.name, icon_key: editing.icon_key ?? 'Tag' }
            : null
        }
        saving={create.isPending || update.isPending}
        error={editorError}
        onSave={save}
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

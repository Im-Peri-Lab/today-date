'use client'

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { ActivityCategory, PlaceCategory } from '@/types'
import { fetchJson } from './fetcher'
import { invalidateDashboardStats } from './useDashboardStats'

const CATEGORY_STALE = 5 * 60_000

export function useActivityCategories() {
  return useQuery({
    queryKey: ['activity-categories'],
    queryFn: async () =>
      (await fetchJson<{ data: ActivityCategory[] }>('/api/activity-categories')).data,
    staleTime: CATEGORY_STALE,
  })
}

export function usePlaceCategories() {
  return useQuery({
    queryKey: ['place-categories'],
    queryFn: async () =>
      (await fetchJson<{ data: PlaceCategory[] }>('/api/place-categories')).data,
    staleTime: CATEGORY_STALE,
  })
}

export function useCategories(track: 'activity' | 'place') {
  const activity = useActivityCategories()
  const place = usePlaceCategories()
  return track === 'activity' ? activity : place
}

// ──────────────────────────────────────────────
// 카테고리 관리(설정 > 카테고리 관리)
// ──────────────────────────────────────────────

export type CategoryTrack = 'activity' | 'place'

/** 관리 화면 행 — 숨긴 카테고리 포함 + 연결된 항목 수. */
export type ManagedCategory = (ActivityCategory | PlaceCategory) & { item_count: number }

const CATEGORY_PATH: Record<CategoryTrack, string> = {
  activity: '/api/activity-categories',
  place: '/api/place-categories',
}

const manageKey = (track: CategoryTrack) => ['categories-manage', track] as const

export function useManagedCategories(track: CategoryTrack) {
  return useQuery({
    queryKey: manageKey(track),
    queryFn: async () =>
      (await fetchJson<{ data: ManagedCategory[] }>(`${CATEGORY_PATH[track]}?scope=manage`)).data,
  })
}

/**
 * 카테고리가 바뀌면 같은 정보를 보여 주는 모든 캐시를 갱신한다 — 필터 칩·폼·위저드 선택지(카테고리 목록),
 * 카드·상세 뱃지(항목에 붙은 카테고리 이름/아이콘, 삭제 시 미분류로 옮겨진 값), 홈 통계.
 * 미마운트 화면도 돌아왔을 때 바로 최신이 되도록 refetchType: 'all'.
 */
function refreshCategoryCaches(qc: QueryClient, track: CategoryTrack) {
  const itemKey = track === 'activity' ? 'activities' : 'places'
  const detailKey = track === 'activity' ? 'activity' : 'place'
  const categoryKey = track === 'activity' ? 'activity-categories' : 'place-categories'
  qc.invalidateQueries({ queryKey: [categoryKey], refetchType: 'all' })
  qc.invalidateQueries({ queryKey: manageKey(track), refetchType: 'all' })
  qc.invalidateQueries({ queryKey: [itemKey], refetchType: 'all' })
  qc.invalidateQueries({ queryKey: [detailKey], refetchType: 'all' })
  invalidateDashboardStats(qc)
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
})

export function useCreateCategory(track: CategoryTrack) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { name: string; icon_key: string }) =>
      fetchJson(CATEGORY_PATH[track], jsonInit('POST', input)),
    onSuccess: () => refreshCategoryCaches(qc, track),
  })
}

export function useUpdateCategory(track: CategoryTrack) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string
      patch: { name?: string; icon_key?: string; is_hidden?: boolean }
    }) => fetchJson(`${CATEGORY_PATH[track]}/${id}`, jsonInit('PATCH', patch)),
    onSuccess: () => refreshCategoryCaches(qc, track),
  })
}

export function useDeleteCategory(track: CategoryTrack) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      (
        await fetchJson<{ data: { id: string; moved: number } }>(
          `${CATEGORY_PATH[track]}/${id}`,
          jsonInit('DELETE')
        )
      ).data,
    onSuccess: () => refreshCategoryCaches(qc, track),
  })
}

/** 순서 변경 — 화면은 즉시 새 순서로 보이고, 실패하면 이전 순서로 되돌린다. */
export function useReorderCategories(track: CategoryTrack) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) =>
      fetchJson(`${CATEGORY_PATH[track]}/order`, jsonInit('PUT', { ids })),
    onMutate: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: manageKey(track) })
      const prev = qc.getQueryData<ManagedCategory[]>(manageKey(track))
      if (prev) {
        const byId = new Map(prev.map((c) => [c.id, c]))
        const ordered = ids.map((id) => byId.get(id)).filter((c): c is ManagedCategory => !!c)
        const rest = prev.filter((c) => !ids.includes(c.id))
        qc.setQueryData(manageKey(track), [...ordered, ...rest])
      }
      return { prev }
    },
    onError: (_err, _ids, ctx) => {
      if (ctx?.prev) qc.setQueryData(manageKey(track), ctx.prev)
    },
    onSettled: () => refreshCategoryCaches(qc, track),
  })
}

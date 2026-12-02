'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Search, Filter, X, ChevronDown } from 'lucide-react'
import { ActivityCard } from './ActivityCard'
import { PlaceCard } from './PlaceCard'
import { CategoryIcon } from './categoryIcon'
import { EmptyState } from './EmptyState'
import { CardGridSkeleton } from './CardGridSkeleton'
import { HomeFab } from '@/components/HomeFab'
import { PageHeader } from '@/components/PageHeader'
import { useQueryClient } from '@tanstack/react-query'
import { PullToRefresh } from '@/components/PullToRefresh'
import { useActivities } from '@/hooks/useActivities'
import { usePlaces } from '@/hooks/usePlaces'
import { useActivityCategories, usePlaceCategories } from '@/hooks/useCategories'
import { pruneCategoryIds } from '@/lib/categoryReorder'
import { useDebounced } from '@/hooks/useDebounced'
import {
  DURATION_OPTIONS,
  TIME_OPTIONS,
  LOCATION_TYPE_OPTIONS,
  MEAL_OPTIONS,
  STATUS_LABELS,
} from '@/lib/labels'
import {
  buildListReturnTo,
  buildDetailHref,
  isListStatus,
  isListTab,
  type ListStatus,
  type ListTab,
} from '@/lib/listReturn'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'

type Track = ListTab

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(styles.chip, active && styles.chipActive)}
    >
      {children}
    </button>
  )
}

function StatusToggle({
  value,
  onChange,
}: {
  value: ListStatus
  onChange: (s: ListStatus) => void
}) {
  const options: { value: ListStatus; label: string }[] = [
    { value: 'wishlist', label: STATUS_LABELS.wishlist },
    { value: 'visited', label: STATUS_LABELS.visited },
  ]
  return (
    <div className={styles.segment}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(styles.segmentBtn, value === opt.value && styles.segmentBtnActive)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  return (
    <div className={styles.search}>
      <Search className={cn(styles.searchIcon, 'h-4 w-4')} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={styles.searchInput}
      />
    </div>
  )
}

/** 필터 버튼(+초기화) 한 줄, 검색바 위 전체 폭, 펼친 칩 패널은 아래 */
function FilterBar({
  count,
  open,
  onToggle,
  onReset,
  search,
  children,
}: {
  count: number
  open: boolean
  onToggle: () => void
  onReset: () => void
  search: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="mt-3">
      {search}
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className={cn(styles.filterToggle, (open || count > 0) && styles.filterToggleActive)}
        >
          <Filter className="h-4 w-4" />
          필터
          {/* 접혔을 때만 개수 뱃지 (펼치면 칩 색으로 구분) */}
          {count > 0 && !open && <span className={styles.filterCount}>{count}</span>}
          {/* 펼침 어포던스 — MapLink/Select와 동일하게 고정 셰브런(회전 없음), 우측 끝 */}
          <ChevronDown className="h-4 w-4" />
        </button>
        {count > 0 && (
          <button type="button" onClick={onReset} className={styles.resetBtn}>
            <X className="h-3.5 w-3.5" />
            초기화
          </button>
        )}
      </div>
      <div
        className={cn(
          'grid transition-all duration-300 ease-out',
          open ? 'mt-3 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        )}
      >
        <div className="overflow-hidden">{children}</div>
      </div>
    </div>
  )
}

/** 펼친 필터 안의 라벨 그룹 (카테고리 / 소요시간 / 시간대 등) */
function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className={cn('mb-1.5', styles.sectionLabel)}>{label}</p>
      <div className="flex flex-wrap gap-x-2 gap-y-2.5">{children}</div>
    </div>
  )
}

const GRID = 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3'

export function ListView() {
  // 홈 통계 카드에서 넘어온 진입 지점(?tab=, ?status=)을 초기값으로 사용하고,
  // 상세 화면 복귀를 위해 이후 탭/상태 변경도 URL에 반영한다.
  const searchParams = useSearchParams()
  const initialTab = searchParams.get('tab')
  const initialStatus = searchParams.get('status')
  // 홈 검색에서 넘어온 검색어(?q=)를 SearchBox 초기값으로 prefill.
  // useDebounced 는 초기값을 그대로 debounced 로 시작하므로 진입 즉시 이 검색어로 조회된다.
  const initialQuery = searchParams.get('q') ?? ''
  const initialTrack: Track = isListTab(initialTab) ? initialTab : 'activity'
  const initialCategoryIds = searchParams.get('category_id')?.split(',').filter(Boolean) ?? []
  const [track, setTrack] = useState<Track>(initialTrack)
  const [status, setStatus] = useState<ListStatus>(
    isListStatus(initialStatus) ? initialStatus : 'wishlist'
  )
  const [search, setSearch] = useState(initialQuery)
  const [filtersOpen, setFiltersOpen] = useState(false)
  // 위시리스트 "방문예정" 필터 — 두 탭이 공유하는 URL 상태(?planned_only=true). 다녀온 곳에선 효력 없음.
  const [plannedOnly, setPlannedOnly] = useState(searchParams.get('planned_only') === 'true')

  // 액티비티 필터
  const [actCats, setActCats] = useState<string[]>(
    initialTrack === 'activity' ? initialCategoryIds : []
  )
  const [actDuration, setActDuration] = useState(
    initialTrack === 'activity' ? (searchParams.get('duration_bucket') ?? '') : ''
  )
  const [actTime, setActTime] = useState(
    initialTrack === 'activity' ? (searchParams.get('time_of_day') ?? '') : ''
  )
  const [actLocationType, setActLocationType] = useState(
    initialTrack === 'activity' ? (searchParams.get('location_type') ?? '') : ''
  )

  // 다이닝 필터
  const [placeCats, setPlaceCats] = useState<string[]>(
    initialTrack === 'place' ? initialCategoryIds : []
  )
  const [placeMeal, setPlaceMeal] = useState(
    initialTrack === 'place' ? (searchParams.get('meal_time') ?? '') : ''
  )

  // 칩은 위시리스트에서만 보이고 효력도 거기서만 — 다녀온 곳으로 갔다 와도 선택은 유지된다.
  const plannedFilterOn = plannedOnly && status === 'wishlist'
  const debouncedSearch = useDebounced(search, 300)
  const queryClient = useQueryClient()

  const activityCats = useActivityCategories()
  const placeCatsQuery = usePlaceCategories()

  // URL 의 category_id 가 지금 고를 수 있는 카테고리(삭제·숨김 제외)에 없으면 무시한다. 상태에서 빼면
  // 아래 replaceState 효과가 URL 에서도 지워 전체 목록이 보인다. 캐시가 낡았을 수 있어 방금 받은
  // (재조회 중이 아닌) 응답으로만 판단한다 — 낡은 목록으로 새 카테고리 id 를 지우지 않도록.
  const activityCatIds = activityCats.data
  const activityCatsFresh = activityCats.isSuccess && !activityCats.isFetching
  useEffect(() => {
    if (!activityCatsFresh || !activityCatIds) return
    setActCats((prev) => pruneCategoryIds(prev, activityCatIds.map((c) => c.id)))
  }, [activityCatsFresh, activityCatIds])
  const placeCatIds = placeCatsQuery.data
  const placeCatsFresh = placeCatsQuery.isSuccess && !placeCatsQuery.isFetching
  useEffect(() => {
    if (!placeCatsFresh || !placeCatIds) return
    setPlaceCats((prev) => pruneCategoryIds(prev, placeCatIds.map((c) => c.id)))
  }, [placeCatsFresh, placeCatIds])

  const activitiesQ = useActivities(
    {
      status,
      categoryIds: actCats,
      duration_bucket: actDuration || undefined,
      time_of_day: actTime || undefined,
      location_type: actLocationType || undefined,
      planned_only: plannedFilterOn || undefined,
      q: debouncedSearch || undefined,
    },
    track === 'activity'
  )

  const placesQ = usePlaces(
    {
      status,
      categoryIds: placeCats,
      meal_time: placeMeal || undefined,
      planned_only: plannedFilterOn || undefined,
      q: debouncedSearch || undefined,
    },
    track === 'place'
  )

  function toggleCat(list: string[], id: string, setter: (v: string[]) => void) {
    setter(list.includes(id) ? list.filter((c) => c !== id) : [...list, id])
  }

  function handleTrackChange(nextTrack: Track) {
    setTrack(nextTrack)
  }

  function handleStatusChange(nextStatus: ListStatus) {
    setStatus(nextStatus)
  }

  // 현재 탭의 모든 필터 + 검색 해제 (UI 상태만 초기화, 필터 로직은 그대로)
  function resetActivityFilters() {
    setActCats([])
    setActDuration('')
    setActTime('')
    setActLocationType('')
    setPlannedOnly(false)
    setSearch('')
  }
  function resetPlaceFilters() {
    setPlaceCats([])
    setPlaceMeal('')
    setPlannedOnly(false)
    setSearch('')
  }

  // 활성 필터 개수 / 검색·필터 사용 여부 (빈 상태 카피 분기용)
  const activityFilterCount =
    actCats.length + (actDuration ? 1 : 0) + (actTime ? 1 : 0) + (actLocationType ? 1 : 0) +
    (plannedFilterOn ? 1 : 0)
  const placeFilterCount = placeCats.length + (placeMeal ? 1 : 0) + (plannedFilterOn ? 1 : 0)
  const activityFiltering = Boolean(debouncedSearch) || activityFilterCount > 0
  const placeFiltering = Boolean(debouncedSearch) || placeFilterCount > 0
  const currentListReturnTo = buildListReturnTo({
    tab: track,
    status,
    q: search || undefined,
    planned_only: plannedFilterOn,
    categoryIds: track === 'activity' ? actCats : placeCats,
    duration_bucket: track === 'activity' ? actDuration || undefined : undefined,
    time_of_day: track === 'activity' ? actTime || undefined : undefined,
    location_type: track === 'activity' ? actLocationType || undefined : undefined,
    meal_time: track === 'place' ? placeMeal || undefined : undefined,
  })

  useEffect(() => {
    window.history.replaceState(null, '', currentListReturnTo)
  }, [currentListReturnTo])

  return (
    <>
      <PullToRefresh
        className="w-full"
        onRefresh={() =>
          queryClient.refetchQueries({
            queryKey: [track === 'activity' ? 'activities' : 'places'],
            type: 'active',
          })
        }
      >
        <div
          className={cn(styles.listBottom, 'mx-auto w-full max-w-4xl px-5 pt-4 lg:px-8 lg:pt-12')}
        >
          {/* 헤더 + 제목/서브카피 (공용 PageHeader — 홈과 동일 간격) */}
          <PageHeader title="우리의 위시리스트" homeNav />

          {/* 탭 */}
          <div className={cn(styles.tabBar, 'mt-4')} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={track === 'activity'}
              onClick={() => handleTrackChange('activity')}
              className={cn(styles.tab, track === 'activity' && styles.tabActive)}
            >
              액티비티
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={track === 'place'}
              onClick={() => handleTrackChange('place')}
              className={cn(styles.tab, track === 'place' && styles.tabActive)}
            >
              다이닝
            </button>
          </div>

          {/* ── 액티비티 탭 ── */}
          {track === 'activity' && (
            <div className="mt-4">
              <StatusToggle value={status} onChange={handleStatusChange} />

              <FilterBar
                count={activityFilterCount}
                open={filtersOpen}
                onToggle={() => setFiltersOpen((v) => !v)}
                onReset={resetActivityFilters}
                search={
                  <SearchBox value={search} onChange={setSearch} placeholder="제목·메모 검색" />
                }
              >
                <div className="space-y-3">
                  <FilterGroup label="카테고리">
                    {activityCats.data?.map((c) => (
                      <Chip
                        key={c.id}
                        active={actCats.includes(c.id)}
                        onClick={() => toggleCat(actCats, c.id, setActCats)}
                      >
                        <CategoryIcon name={c.name} iconKey={c.icon_key} className="h-3.5 w-3.5" />
                        {c.name}
                      </Chip>
                    ))}
                  </FilterGroup>
                  <FilterGroup label="실내/실외">
                    {LOCATION_TYPE_OPTIONS.map((o) => (
                      <Chip
                        key={o.value}
                        active={actLocationType === o.value}
                        onClick={() =>
                          setActLocationType(actLocationType === o.value ? '' : o.value)
                        }
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </FilterGroup>
                  <FilterGroup label="소요시간">
                    {DURATION_OPTIONS.map((o) => (
                      <Chip
                        key={o.value}
                        active={actDuration === o.value}
                        onClick={() => setActDuration(actDuration === o.value ? '' : o.value)}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </FilterGroup>
                  <FilterGroup label="시간대">
                    {TIME_OPTIONS.map((o) => (
                      <Chip
                        key={o.value}
                        active={actTime === o.value}
                        onClick={() => setActTime(actTime === o.value ? '' : o.value)}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </FilterGroup>
                  {status === 'wishlist' && (
                    <FilterGroup label="방문 예정">
                      <Chip active={plannedOnly} onClick={() => setPlannedOnly(!plannedOnly)}>
                        방문예정
                      </Chip>
                    </FilterGroup>
                  )}
                </div>
              </FilterBar>

              <div className="mt-4">
                {activitiesQ.isLoading ? (
                  <CardGridSkeleton />
                ) : activitiesQ.data && activitiesQ.data.length > 0 ? (
                  <div className={GRID}>
                    {activitiesQ.data.map((a) => (
                      <ActivityCard key={a.id} activity={a} returnTo={currentListReturnTo} />
                    ))}
                  </div>
                ) : activityFiltering ? (
                  <EmptyState
                    noResults
                    message="찾으시는 항목이 없어요 💜"
                    hint="다른 검색어나 필터로 시도해보세요"
                  />
                ) : (
                  <EmptyState
                    message={
                      status === 'wishlist'
                        ? '아직 가보고 싶은 액티비티가 없어요'
                        : '아직 다녀온 액티비티가 없어요'
                    }
                    hint="함께 하고 싶은 액티비티를 추가해 보세요"
                    addHref={buildDetailHref('/activities/new', {
                      returnTo: currentListReturnTo,
                    })}
                    addLabel="첫 액티비티 추가하기"
                  />
                )}
              </div>
            </div>
          )}

          {/* ── 다이닝 탭 ── */}
          {track === 'place' && (
            <div className="mt-4">
              <StatusToggle value={status} onChange={handleStatusChange} />

              <FilterBar
                count={placeFilterCount}
                open={filtersOpen}
                onToggle={() => setFiltersOpen((v) => !v)}
                onReset={resetPlaceFilters}
                search={
                  <SearchBox
                    value={search}
                    onChange={setSearch}
                    placeholder="제목·메모·지역 검색"
                  />
                }
              >
                <div className="space-y-3">
                  <FilterGroup label="카테고리">
                    {placeCatsQuery.data?.map((c) => (
                      <Chip
                        key={c.id}
                        active={placeCats.includes(c.id)}
                        onClick={() => toggleCat(placeCats, c.id, setPlaceCats)}
                      >
                        <CategoryIcon name={c.name} iconKey={c.icon_key} className="h-3.5 w-3.5" />
                        {c.name}
                      </Chip>
                    ))}
                  </FilterGroup>
                  <FilterGroup label="식사시간">
                    {MEAL_OPTIONS.map((o) => (
                      <Chip
                        key={o.value}
                        active={placeMeal === o.value}
                        onClick={() => setPlaceMeal(placeMeal === o.value ? '' : o.value)}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </FilterGroup>
                  {status === 'wishlist' && (
                    <FilterGroup label="방문 예정">
                      <Chip active={plannedOnly} onClick={() => setPlannedOnly(!plannedOnly)}>
                        방문예정
                      </Chip>
                    </FilterGroup>
                  )}
                </div>
              </FilterBar>

              <div className="mt-4">
                {placesQ.isLoading ? (
                  <CardGridSkeleton />
                ) : placesQ.data && placesQ.data.length > 0 ? (
                  <div className={GRID}>
                    {placesQ.data.map((p) => (
                      <PlaceCard key={p.id} place={p} returnTo={currentListReturnTo} />
                    ))}
                  </div>
                ) : placeFiltering ? (
                  <EmptyState
                    noResults
                    message="찾으시는 항목이 없어요 💜"
                    hint="다른 검색어나 필터로 시도해보세요"
                  />
                ) : (
                  <EmptyState
                    message={
                      status === 'wishlist'
                        ? '아직 가보고 싶은 다이닝이 없어요'
                        : '아직 다녀온 다이닝이 없어요'
                    }
                    hint="가고 싶은 다이닝을 추가해 보세요"
                    addHref={buildDetailHref('/places/new', {
                      returnTo: currentListReturnTo,
                    })}
                    addLabel="첫 다이닝 추가하기"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </PullToRefresh>

      {/* FAB — 홈과 동일 (액티비티/다이닝 추가 메뉴). position:fixed 라 래퍼 밖에 둔다 */}
      <HomeFab returnTo={currentListReturnTo} />
    </>
  )
}

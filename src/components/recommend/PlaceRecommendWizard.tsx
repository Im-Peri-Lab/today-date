'use client'

import { useState } from 'react'
import Link from 'next/link'
import { TopBar } from '@/components/TopBar'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Sparkles,
  RotateCcw,
  Plus,
  UtensilsCrossed,
  Utensils,
  Sunset,
  Loader2,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MiniHeart } from '@/components/BrandMark'
import { Input } from '@/components/ui/input'
import { PlaceCard } from '@/components/track/PlaceCard'
import { CategoryIcon } from '@/components/track/categoryIcon'
import { usePlaceCategories } from '@/hooks/useCategories'
import {
  useRecommendPlace,
  type PlaceRecommendResponse,
} from '@/hooks/useRecommend'
import { useWizardUrlSync } from '@/hooks/useWizardUrlSync'
import { useDelayedAdvance } from '@/hooks/useDelayedAdvance'
import { readPlaceResult, stashPlaceResult } from '@/lib/recommend/resultCache'
import { pushWizardUrl, replaceWizardUrl, currentWizardUrl } from '@/lib/recommend/wizardUrl'
import { buildDetailHref } from '@/lib/listReturn'
import {
  type PlaceWizardUrlState,
  readPlaceWizardUrlState,
  buildPlaceWizardQuery,
  placeConditionsKey,
} from '@/lib/recommend/placeWizardUrl'
import { cn } from '@/lib/utils'
import styles from '@/components/screens.module.css'
import type { MealTime } from '@/types'

const MEALS: { value: MealTime; icon: LucideIcon; label: string; sub: string }[] = [
  { value: 'lunch', icon: Utensils, label: '점심', sub: '가볍게 한 끼' },
  { value: 'dinner', icon: Sunset, label: '저녁', sub: '분위기 있게' },
]

// push/replace의 의미 차이와 히스토리 전략은 wizardUrl.ts에 공통화 — 여기선 다이닝 전용
// 쿼리 문자열만 결합한다.
function pushPlaceWizardState(s: PlaceWizardUrlState) {
  pushWizardUrl(buildPlaceWizardQuery(s))
}
function replacePlaceWizardState(s: PlaceWizardUrlState) {
  replaceWizardUrl(buildPlaceWizardQuery(s))
}

function StepDots({ step }: { step: number }) {
  return (
    <div className="mb-6 flex justify-center gap-1.5">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={cn(
            'h-1.5 rounded-full transition-all',
            n === step
              ? 'w-6 bg-[var(--s-active-fill,#7c3aed)]'
              : 'w-1.5 bg-[var(--s-faint,#9ca3af)]'
          )}
        />
      ))}
    </div>
  )
}

export function PlaceRecommendWizard() {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [showResult, setShowResult] = useState(false)
  const [meal, setMeal] = useState<MealTime | null>(null)
  const [area, setArea] = useState('')
  const [categoryIds, setCategoryIds] = useState<string[]>([])
  const [result, setResult] = useState<PlaceRecommendResponse | null>(null)

  const cats = usePlaceCategories()
  const recommend = useRecommendPlace()
  // 선택 카드 자동 전환(1단계 식사): 선택 틴트를 잠깐 보여 준 뒤 전환 + 연타 방지(SKILL §5)
  const advance = useDelayedAdvance()

  // 조건만으로 결과를 다시 조회 — 마운트 시 URL이 이미 step=result인데 sessionStorage
  // 캐시가 없을 때(사생활 보호 모드 등 저장이 막혔거나 최초 진입 등)의 폴백 전용.
  // 이 시점엔 result가 항상 비어 있으므로(새로 마운트된 인스턴스) run()과 달리 재조회 여부를
  // 따질 필요 없이 바로 호출하며, 히스토리도 건드리지 않는다(이미 그 URL에 있으므로).
  function fetchResultForUrlState(next: PlaceWizardUrlState) {
    if (!next.meal) return
    recommend.mutate(
      {
        meal_time: next.meal,
        area: next.area.trim() || undefined,
        category_ids: next.categoryIds.length > 0 ? next.categoryIds : undefined,
      },
      {
        onSuccess: (data) => {
          setResult(data)
          setShowResult(true)
          stashPlaceResult(placeConditionsKey(next), data)
        },
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : '추천 중 오류가 발생했습니다.'),
      }
    )
  }

  // URL → state 동기화(마운트 1회 + popstate마다). `window.location`은 next/link의 클라이언트
  // 사이드 전환(예: 상세 화면 "추천 결과로" 복귀) 중에는 렌더 시점에 아직 갱신되지 않은 경우가
  // 있어 useState 지연 초기화 대신 커밋 이후 실행되는 이펙트에서 읽어야 안전하다.
  useWizardUrlSync(readPlaceWizardUrlState, (next, source) => {
    advance.cancel() // 대기 중 자동 전환이 있으면 히스토리 이동이 우선
    setMeal(next.meal)
    setArea(next.area)
    setCategoryIds(next.categoryIds)

    if (next.step !== 'result') {
      setShowResult(false)
      setStep(next.step)
      return
    }

    if (source === 'mount') {
      // URL이 이미 step=result로 새로 마운트되는 경우(결과 카드 → 상세 → 복귀 등, 실제 페이지
      // 이동). result 데이터 자체는 URL에 담기지 않으므로 먼저 sessionStorage 캐시에서 복원을
      // 시도한다 — 재조회하면 pickTopWithShuffle이 매번 다른 카드를 뽑을 수 있어 "정확히 그
      // 결과 화면으로 복귀"가 깨지기 때문. 캐시가 없을 때만(조건이 바뀌었거나 저장이 막힌 경우)
      // 실제 재조회로 폴백한다.
      setStep(3)
      const cached = readPlaceResult(placeConditionsKey(next))
      if (cached) {
        setResult(cached)
        setShowResult(true)
      } else {
        fetchResultForUrlState(next)
      }
    } else if (result) {
      // 이미 마운트된 채로 popstate만 발생 — 결과가 메모리에 남아있으면 그대로 재사용.
      setShowResult(true)
    } else {
      // result 데이터가 메모리에 없는 채로 step=result를 만나면(새로고침 등) 결과 화면 대신
      // 마지막 입력 단계로 대체한다.
      setShowResult(false)
      setStep(3)
    }
  })

  function run(overrideCategories?: string[]) {
    if (!meal) return
    const ids = overrideCategories ?? categoryIds
    // run()은 step3→결과 진입과 결과 화면 내 재조회("다른 추천 보기") 모두에서 호출된다 —
    // 히스토리 엔트리는 "결과 화면 진입" 그 자체에서만 한 번 쌓아야 하므로, 호출 시점에
    // 아직 결과 화면이 아니었을 때만(=최초 진입) push 한다. (URL이 이미 step=result인 채로
    // 마운트될 때의 재조회는 별도의 fetchResultForUrlState가 담당하며 run()을 거치지
    // 않으므로 여기서 고려하지 않아도 된다.)
    const enteringResult = !showResult
    recommend.mutate(
      {
        meal_time: meal,
        area: area.trim() || undefined,
        category_ids: ids.length > 0 ? ids : undefined,
      },
      {
        onSuccess: (data) => {
          setResult(data)
          setShowResult(true)
          // 트랙당 슬롯 하나뿐이라 매 성공 응답이 그대로 최신값으로 덮어쓴다 — "다른 추천
          // 보기"로 화면이 갱신될 때도 다음 뒤로가기 복귀가 그 최신 화면을 그대로 복원하게 한다.
          stashPlaceResult(placeConditionsKey({ meal, area, categoryIds: ids }), data)
          if (enteringResult) {
            pushPlaceWizardState({ step: 'result', meal, area, categoryIds: ids })
          }
        },
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : '추천 중 오류가 발생했습니다.'),
      }
    )
  }

  function reset() {
    advance.cancel()
    setStep(1)
    setShowResult(false)
    setResult(null)
    setMeal(null)
    setArea('')
    setCategoryIds([])
    pushPlaceWizardState({ step: 1, meal: null, area: '', categoryIds: [] })
  }

  function toggleCat(id: string) {
    setCategoryIds((prev) => {
      const next = prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
      // 화면 전환 없이 같은 단계(step3)에 머무는 값 변경 — 새 엔트리를 쌓지 않고
      // 현재 엔트리만 갱신해 뒤로가기/앞으로가기로 돌아왔을 때도 반영되게 한다.
      replacePlaceWizardState({ step, meal, area, categoryIds: next })
      return next
    })
  }

  // ── 결과 화면 ──
  if (showResult && result) {
    // 결과 카드 → 상세 진입 후 "추천 결과로" 복귀 시 정확히 이 결과 화면(선택 조건 포함)으로
    // 돌아오게 하는 returnTo.
    const resultReturnTo = currentWizardUrl()
    return (
      <div className="mx-auto w-full max-w-4xl px-5 py-10 lg:px-8 lg:py-14">
        <TopBar className="mb-3">
          <button
            onClick={reset}
            className={cn('inline-flex items-center gap-1.5 text-sm', styles.backLink)}
          >
            <ArrowLeft className="h-4 w-4" />
            처음부터
          </button>
        </TopBar>

        <div className="mb-6 text-center">
          <span className={cn(styles.gradIcon, 'h-8 w-8')}>
            <UtensilsCrossed className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h1 className={cn('mt-3 text-xl font-semibold', styles.ink)}>
            {result.reason.replace(/\s*💜\s*$/, '')}
          </h1>
        </div>

        <div className="relative">
          <div
            className={cn(
              recommend.isPending && 'pointer-events-none opacity-40 transition-opacity'
            )}
          >
            {result.recommendations.length === 0 ? (
              <div
                className={cn(
                  'mx-auto flex w-full flex-col items-center rounded-xl border px-6 py-12 text-center sm:max-w-md',
                  styles.recEmptyBox
                )}
              >
                <MiniHeart className="h-10 w-10 lg:h-10 lg:w-10" />
                <p className={cn('mt-3 font-medium', styles.ink)}>가고 싶은 곳을 더 모아보세요</p>

                <Link href={buildDetailHref('/places/new', { returnTo: resultReturnTo })} className="mx-auto mt-6 block w-full sm:max-w-xs">
                  <Button
                    className={cn(
                      'h-10 w-full gap-1.5 text-white hover:brightness-105',
                      styles.gradIcon
                    )}
                  >
                    <Plus className="h-4 w-4" />
                    다이닝 추가하기
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
                {result.recommendations.map((p) => (
                  // 1~2개여도 가운데로 모이게 flex+justify-center. 폭은 3열 그리드와 동일(≈267px),
                  // 단독일 때 화면을 꽉 채우지 않도록 sm 이상 max-width 캡. 모바일은 w-full 그대로.
                  <div
                    key={p.id}
                    className="w-full sm:w-[calc(50%-0.5rem)] sm:max-w-[280px] lg:w-[calc(33.333%-0.667rem)]"
                  >
                    <PlaceCard place={p} hideMenu returnTo={resultReturnTo} />
                  </div>
                ))}
              </div>
            )}
          </div>
          {recommend.isPending && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <Loader2 className={cn('h-6 w-6 animate-spin', styles.accent)} />
              <p className={cn('text-sm', styles.sub)}>다른 추천을 찾고 있어요</p>
            </div>
          )}
        </div>

        {/* 하단 액션: 액티비티 화면과 동일한 max-w-md 세로 스택(동일 높이 40px). 다른 추천 보기 → 처음부터 */}
        <div className="mx-auto mt-6 flex w-full flex-col gap-2 sm:max-w-xs">
          {result.poolSize > 3 && (
            <Button
              className={cn(
                'h-10 w-full gap-1.5 text-white hover:brightness-105',
                styles.detailPrimaryBtn
              )}
              onClick={() => run()}
              disabled={recommend.isPending}
            >
              <RotateCcw className="h-4 w-4" />
              다른 추천 보기
            </Button>
          )}
          <Button
            variant="ghost"
            className={cn(
              'h-10 w-full bg-transparent text-[color:var(--s-sub,#6b7280)]',
              // 액티비티 화면과 동일: 회색 채움 hover 폐기 → 투명 유지 + accent 글씨
              'hover:bg-transparent hover:text-[color:var(--s-active-text,#7c3aed)]'
            )}
            onClick={reset}
            disabled={recommend.isPending}
          >
            처음부터
          </Button>
        </div>
      </div>
    )
  }

  // ── 마법사 화면 ──
  return (
    <div className="mx-auto w-full max-w-lg px-5 py-10 lg:py-14">
      {/* 1단계는 아직 아무 선택도 하지 않아 리셋할 대상이 없다 — 유일한 동작은 홈 이탈
          자체이므로 목적지 이동형("홈으로"+Link). 2단계부터는 이미 선택한 값이 있어
          되돌릴 대상이 생기므로 상태 리셋형("처음부터"+reset())으로 분기(§13). */}
      <TopBar className="mb-3">
        {step === 1 ? (
          <Link href="/" className={cn('inline-flex items-center gap-1.5 text-sm', styles.backLink)}>
            <ArrowLeft className="h-4 w-4" />
            홈으로
          </Link>
        ) : (
          <button
            type="button"
            onClick={reset}
            className={cn('inline-flex items-center gap-1.5 text-sm', styles.backLink)}
          >
            <ArrowLeft className="h-4 w-4" />
            처음부터
          </button>
        )}
      </TopBar>

      <div className={cn(styles.card, 'px-6 py-8 lg:px-8 lg:py-10')}>
        <div className="mb-6 text-center">
          <span className={cn(styles.gradIcon, 'h-8 w-8')}>
            <UtensilsCrossed className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <h1 className={cn('mt-3 text-xl font-semibold', styles.ink)}>오늘 뭐먹을까?</h1>
        </div>

        <StepDots step={step} />

        {step === 1 && (
          <div className="space-y-4">
            <p className={cn('text-center text-sm', styles.sub)}>언제 먹을까요?</p>
            <div className="grid grid-cols-2 gap-3">
              {MEALS.map((m) => {
                const active = meal === m.value
                return (
                  <button
                    key={m.value}
                    type="button"
                    onPointerDown={advance.onPointerDown}
                    onClick={(e) => {
                      // 선택값은 즉시(틴트 노출), 단계 전환·히스토리는 잠시 뒤. 대기 중 연타는 무시.
                      const scheduled = advance.schedule(() => {
                        setStep(2)
                        // 방금 고른 값을 "떠나는" step1 엔트리에도 반영 — 뒤로가기로 이 단계에
                        // 돌아왔을 때 방금 고른 값이 미선택 상태로 보이지 않도록.
                        replacePlaceWizardState({ step: 1, meal: m.value, area, categoryIds })
                        pushPlaceWizardState({ step: 2, meal: m.value, area, categoryIds })
                      }, e)
                      if (scheduled) setMeal(m.value)
                    }}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-xl border p-5 transition-all',
                      styles.optionCard,
                      active && styles.optionCardActive
                    )}
                  >
                    <m.icon
                      className={cn('h-7 w-7 shrink-0', !active && styles.accent)}
                      strokeWidth={2}
                    />
                    <span className={cn('font-medium', !active && styles.ink)}>{m.label}</span>
                    <span className={cn('text-xs', !active && styles.sub)}>{m.sub}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <p className={cn('text-center text-sm', styles.sub)}>
              가고 싶은 동네가 있어요? <span className={styles.faint}>(선택)</span>
            </p>
            <Input
              value={area}
              onChange={(e) => {
                const next = e.target.value
                setArea(next)
                // 텍스트 입력은 화면 전환이 아니므로 push 대신 현재(step2) 엔트리만 갱신 —
                // 키 입력마다 히스토리가 쌓이지 않으면서도 뒤로가기 시 입력값이 보존된다.
                replacePlaceWizardState({ step: 2, meal, area: next, categoryIds })
              }}
              placeholder="예: 마포, 강남, 성수동"
              autoFocus
            />
            <div className="space-y-2 pt-2">
              <Button
                className={cn('h-10 w-full text-white hover:brightness-105', styles.detailPrimaryBtn)}
                onClick={() => {
                  setStep(3)
                  pushPlaceWizardState({ step: 3, meal, area, categoryIds })
                }}
              >
                다음
              </Button>
              <Button
                variant="outline"
                className="h-10 w-full"
                onClick={() => {
                  setStep(1)
                  pushPlaceWizardState({ step: 1, meal, area, categoryIds })
                }}
              >
                이전
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <p className={cn('text-center text-sm', styles.sub)}>
              카테고리를 골라볼까요? <span className={styles.faint}>(선택)</span>
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {cats.data?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCat(c.id)}
                  className={cn(styles.chip, categoryIds.includes(c.id) && styles.chipActive)}
                >
                  <CategoryIcon name={c.name} iconKey={c.icon_key} className="h-3.5 w-3.5" />
                  {c.name}
                </button>
              ))}
            </div>
            <div className="space-y-2 pt-2">
              <Button
                className={cn(
                  'h-10 w-full gap-1.5 text-white hover:brightness-105',
                  styles.detailPrimaryBtn
                )}
                onClick={() => run()}
                disabled={recommend.isPending}
              >
                {recommend.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {recommend.isPending ? '추천 받는 중...' : '추천 받기'}
              </Button>
              <Button
                variant="outline"
                className="h-10 w-full"
                onClick={() => {
                  setStep(2)
                  pushPlaceWizardState({ step: 2, meal, area, categoryIds })
                }}
              >
                이전
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
